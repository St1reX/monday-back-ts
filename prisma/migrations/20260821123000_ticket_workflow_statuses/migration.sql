INSERT INTO "workflow_statuses" (
    "scope",
    "code",
    "label",
    "color",
    "icon",
    "sort_order",
    "is_default",
    "is_terminal",
    "active",
    "department_id"
)
SELECT *
FROM (
    VALUES
        ('ticket', 'new', 'Nowe', '#2563eb', 'circle-plus', 10, true, false, true, NULL::integer),
        ('ticket', 'in_progress', 'W trakcie', '#f59e0b', 'loader', 20, false, false, true, NULL::integer),
        ('ticket', 'resolved', 'Rozwiązane', '#16a34a', 'circle-check', 30, false, true, true, NULL::integer),
        ('ticket', 'closed', 'Zamknięte', '#64748b', 'archive', 40, false, true, true, NULL::integer)
) AS seed("scope", "code", "label", "color", "icon", "sort_order", "is_default", "is_terminal", "active", "department_id")
WHERE NOT EXISTS (
    SELECT 1
    FROM "workflow_statuses"
    WHERE "workflow_statuses"."scope" = seed."scope"
      AND "workflow_statuses"."code" = seed."code"
      AND "workflow_statuses"."department_id" IS NULL
);

ALTER TABLE "tickets" ADD COLUMN "status_id" INTEGER;
ALTER TABLE "tickets" ADD COLUMN "department_id" INTEGER;

UPDATE "tickets"
SET "department_id" = "departments"."id"
FROM "departments"
WHERE lower("departments"."slug") = lower("tickets"."department")
   OR lower("departments"."name") = lower("tickets"."department")
   OR lower(COALESCE("departments"."shortcut", '')) = lower("tickets"."department");

UPDATE "tickets"
SET "status_id" = "workflow_statuses"."id"
FROM "workflow_statuses"
WHERE "workflow_statuses"."scope" = 'ticket'
  AND "workflow_statuses"."department_id" IS NULL
  AND "workflow_statuses"."code" = CASE
      WHEN "tickets"."status" IN ('Nowe', 'new') THEN 'new'
      WHEN "tickets"."status" IN ('W trakcie', 'in_progress') THEN 'in_progress'
      WHEN "tickets"."status" IN ('Rozwiązane', 'resolved') THEN 'resolved'
      WHEN "tickets"."status" IN ('Zamknięte', 'closed') THEN 'closed'
      ELSE 'new'
  END;

UPDATE "tickets"
SET "status_id" = (
    SELECT "id"
    FROM "workflow_statuses"
    WHERE "scope" = 'ticket'
      AND "code" = 'new'
      AND "department_id" IS NULL
    LIMIT 1
)
WHERE "status_id" IS NULL;

ALTER TABLE "tickets" ALTER COLUMN "status_id" SET NOT NULL;

DROP INDEX IF EXISTS "tickets_status_created_at_idx";
DROP INDEX IF EXISTS "tickets_department_status_idx";

ALTER TABLE "tickets" DROP COLUMN "status";
ALTER TABLE "tickets" DROP COLUMN "department";

ALTER TABLE "tickets"
    ADD CONSTRAINT "tickets_status_id_fkey"
    FOREIGN KEY ("status_id") REFERENCES "workflow_statuses"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tickets"
    ADD CONSTRAINT "tickets_department_id_fkey"
    FOREIGN KEY ("department_id") REFERENCES "departments"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "tickets_status_id_created_at_idx" ON "tickets"("status_id", "created_at");
CREATE INDEX "tickets_department_id_status_id_idx" ON "tickets"("department_id", "status_id");
