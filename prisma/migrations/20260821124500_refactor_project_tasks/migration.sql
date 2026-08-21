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
        ('project_task', 'todo', 'Do zrobienia', '#64748b', 'circle', 10, true, false, true, NULL::integer),
        ('project_task', 'in_progress', 'W trakcie', '#3b82f6', 'loader', 20, false, false, true, NULL::integer),
        ('project_task', 'done', 'Ukończone', '#10b981', 'check-circle', 30, false, true, true, NULL::integer),
        ('project_task', 'blocked', 'Zablokowane', '#ef4444', 'ban', 40, false, false, true, NULL::integer)
) AS seed("scope", "code", "label", "color", "icon", "sort_order", "is_default", "is_terminal", "active", "department_id")
WHERE NOT EXISTS (
    SELECT 1
    FROM "workflow_statuses"
    WHERE "workflow_statuses"."scope" = seed."scope"
      AND "workflow_statuses"."code" = seed."code"
      AND "workflow_statuses"."department_id" IS NULL
);

UPDATE "workflow_statuses"
SET "code" = 'in_progress'
WHERE "scope" = 'project_task'
  AND "code" = 'inprogress'
  AND "department_id" IS NULL
  AND NOT EXISTS (
      SELECT 1
      FROM "workflow_statuses" existing
      WHERE existing."scope" = 'project_task'
        AND existing."code" = 'in_progress'
        AND existing."department_id" IS NULL
  );

ALTER TABLE "projects_tasks" ADD COLUMN "status_id" INTEGER;

UPDATE "projects_tasks"
SET "status_id" = "workflow_statuses"."id"
FROM "workflow_statuses"
WHERE "workflow_statuses"."scope" = 'project_task'
  AND "workflow_statuses"."department_id" IS NULL
  AND "workflow_statuses"."code" = CASE
      WHEN "projects_tasks"."status" IN ('inprogress', 'in_progress') THEN 'in_progress'
      WHEN "projects_tasks"."status" = 'done' THEN 'done'
      WHEN "projects_tasks"."status" = 'blocked' THEN 'blocked'
      ELSE 'todo'
  END;

UPDATE "projects_tasks"
SET "status_id" = (
    SELECT "id"
    FROM "workflow_statuses"
    WHERE "scope" = 'project_task'
      AND "code" = 'todo'
      AND "department_id" IS NULL
    LIMIT 1
)
WHERE "status_id" IS NULL;

ALTER TABLE "projects_tasks" ALTER COLUMN "status_id" SET NOT NULL;

ALTER TABLE "projects_tasks" DROP COLUMN "status";
ALTER TABLE "projects_tasks" DROP COLUMN "priority";
ALTER TABLE "projects_tasks" DROP COLUMN "is_ticket";

DROP TABLE IF EXISTS "projects_activity_log";

ALTER TABLE "projects_tasks"
    ADD CONSTRAINT "projects_tasks_status_id_fkey"
    FOREIGN KEY ("status_id") REFERENCES "workflow_statuses"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "projects_tasks_status_id_updated_at_idx" ON "projects_tasks"("status_id", "updated_at");
CREATE INDEX "projects_tasks_category_id_status_id_idx" ON "projects_tasks"("category_id", "status_id");
