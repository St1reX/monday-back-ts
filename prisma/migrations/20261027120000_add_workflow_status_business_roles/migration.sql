ALTER TABLE "workflow_statuses"
    ADD COLUMN "is_cut_status" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "is_archive_status" BOOLEAN NOT NULL DEFAULT false;

-- Before normalizing duplicate terminal statuses, refuse to change a status
-- still used by an active record. This keeps open workflows untouched.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "workflow_statuses" AS status
        JOIN "departments" AS department ON department."id" = status."department_id"
        JOIN "order_items" AS item ON item."status_id" = status."id"
        JOIN "orders_rel" AS department_order ON department_order."id" = item."order_id"
        WHERE status."scope" = 'department_item'
          AND status."active" = true
          AND status."is_terminal" = true
          AND department_order."is_archived" = false
          AND NOT (
              (department."slug" = 'progi' AND status."code" = 'DONE')
              OR (department."slug" = 'blotniki' AND status."code" = 'PACKED')
              OR (department."slug" = 'opaski' AND status."code" = 'PACKED')
              OR (department."slug" = 'ss' AND status."code" = 'PACKED')
          )
    ) THEN
        RAISE EXCEPTION 'Nie mozna zdezaktywowac powielonego terminalnego statusu department_item: jest uzywany przez niearchiwalne zamowienie.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "workflow_statuses" AS status
        JOIN "braki_shortages" AS shortage ON shortage."status_id" = status."id"
        WHERE status."scope" = 'shortage'
          AND status."department_id" IS NULL
          AND status."active" = true
          AND status."is_terminal" = true
          AND status."code" <> 'DONE'
          AND status."code" <> 'ARCHIVED'
          AND shortage."is_archived" = false
    ) THEN
        RAISE EXCEPTION 'Nie mozna zdezaktywowac powielonego terminalnego statusu shortage: jest uzywany przez niearchiwalny brak.';
    END IF;
END $$;

-- Deactivate only terminal duplicates that passed the active-record guard.
-- Their terminal flag remains unchanged for correct history and statistics.
UPDATE "workflow_statuses" AS status
SET "active" = false,
    "updated_at" = NOW()
FROM "departments" AS department
WHERE status."scope" = 'department_item'
  AND status."department_id" = department."id"
  AND status."active" = true
  AND status."is_terminal" = true
  AND NOT (
      (department."slug" = 'progi' AND status."code" = 'DONE')
      OR (department."slug" = 'blotniki' AND status."code" = 'PACKED')
      OR (department."slug" = 'opaski' AND status."code" = 'PACKED')
      OR (department."slug" = 'ss' AND status."code" = 'PACKED')
  );

UPDATE "workflow_statuses"
SET "active" = false,
    "updated_at" = NOW()
WHERE "scope" = 'shortage'
  AND "department_id" IS NULL
  AND "active" = true
  AND "is_terminal" = true
  AND "code" NOT IN ('DONE', 'ARCHIVED');

-- Do not silently invent workflow configuration. All agreed target statuses
-- must already exist before the migration can continue.
DO $$
DECLARE
    missing_roles TEXT;
BEGIN
    SELECT string_agg(expected.department_slug || ':' || expected.code, ', ')
    INTO missing_roles
    FROM (
        VALUES
            ('progi', 'CUT'),
            ('progi', 'DONE'),
            ('blotniki', 'LASER_CUT'),
            ('blotniki', 'PACKED'),
            ('opaski', 'IN_PROGRESS'),
            ('opaski', 'PACKED'),
            ('ss', 'LASER_CUT'),
            ('ss', 'PACKED')
    ) AS expected(department_slug, code)
    WHERE NOT EXISTS (
        SELECT 1
        FROM "departments" AS department
        JOIN "workflow_statuses" AS status
          ON status."department_id" = department."id"
         AND status."scope" = 'department_item'
         AND status."code" = expected.code
        WHERE department."slug" = expected.department_slug
    );

    IF missing_roles IS NOT NULL THEN
        RAISE EXCEPTION 'Brakuje statusow wymaganych do konfiguracji workflow: %', missing_roles;
    END IF;
END $$;

UPDATE "workflow_statuses"
SET "is_cut_status" = false,
    "is_archive_status" = false;

UPDATE "workflow_statuses"
SET "is_cut_status" = true,
    "active" = true,
    "updated_at" = NOW()
WHERE "scope" = 'shortage'
  AND "department_id" IS NULL
  AND "code" = 'CUT';

UPDATE "workflow_statuses"
SET "is_terminal" = true,
    "active" = true,
    "updated_at" = NOW()
WHERE "scope" = 'shortage'
  AND "department_id" IS NULL
  AND "code" = 'DONE';

UPDATE "workflow_statuses"
SET "is_archive_status" = true,
    "active" = true,
    "updated_at" = NOW()
WHERE "scope" = 'shortage'
  AND "department_id" IS NULL
  AND "code" = 'ARCHIVED';

UPDATE "workflow_statuses" AS status
SET "is_cut_status" = true,
    "active" = true,
    "updated_at" = NOW()
FROM "departments" AS department
WHERE status."department_id" = department."id"
  AND status."scope" = 'department_item'
  AND (
      (department."slug" = 'progi' AND status."code" = 'CUT')
      OR (department."slug" = 'blotniki' AND status."code" = 'LASER_CUT')
      OR (department."slug" = 'opaski' AND status."code" = 'IN_PROGRESS')
      OR (department."slug" = 'ss' AND status."code" = 'LASER_CUT')
  );

UPDATE "workflow_statuses" AS status
SET "is_terminal" = true,
    "active" = true,
    "updated_at" = NOW()
FROM "departments" AS department
WHERE status."department_id" = department."id"
  AND status."scope" = 'department_item'
  AND (
      (department."slug" = 'progi' AND status."code" = 'DONE')
      OR (department."slug" = 'blotniki' AND status."code" = 'PACKED')
      OR (department."slug" = 'opaski' AND status."code" = 'PACKED')
      OR (department."slug" = 'ss' AND status."code" = 'PACKED')
  );

ALTER TABLE "workflow_statuses"
    ADD CONSTRAINT "workflow_statuses_cut_not_terminal_check"
        CHECK (NOT ("is_cut_status" AND "is_terminal")),
    ADD CONSTRAINT "workflow_statuses_cut_scope_check"
        CHECK (NOT "is_cut_status" OR "scope" IN ('shortage', 'department_item')),
    ADD CONSTRAINT "workflow_statuses_archive_scope_check"
        CHECK (NOT "is_archive_status" OR ("scope" = 'shortage' AND "department_id" IS NULL));

CREATE UNIQUE INDEX "workflow_statuses_active_shortage_cut_key"
    ON "workflow_statuses" ("scope")
    WHERE "scope" = 'shortage'
      AND "department_id" IS NULL
      AND "active" = true
      AND "is_cut_status" = true;

CREATE UNIQUE INDEX "workflow_statuses_active_shortage_terminal_key"
    ON "workflow_statuses" ("scope")
    WHERE "scope" = 'shortage'
      AND "department_id" IS NULL
      AND "active" = true
      AND "is_terminal" = true
      AND "is_archive_status" = false;

CREATE UNIQUE INDEX "workflow_statuses_active_shortage_archive_key"
    ON "workflow_statuses" ("scope")
    WHERE "scope" = 'shortage'
      AND "department_id" IS NULL
      AND "active" = true
      AND "is_archive_status" = true;

CREATE UNIQUE INDEX "workflow_statuses_active_department_item_cut_key"
    ON "workflow_statuses" ("scope", "department_id")
    WHERE "scope" = 'department_item'
      AND "department_id" IS NOT NULL
      AND "active" = true
      AND "is_cut_status" = true;

CREATE UNIQUE INDEX "workflow_statuses_active_department_item_terminal_key"
    ON "workflow_statuses" ("scope", "department_id")
    WHERE "scope" = 'department_item'
      AND "department_id" IS NOT NULL
      AND "active" = true
      AND "is_terminal" = true;
