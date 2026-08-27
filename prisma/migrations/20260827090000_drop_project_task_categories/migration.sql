DROP INDEX IF EXISTS "projects_tasks_category_id_status_id_idx";

ALTER TABLE "projects_tasks"
    DROP CONSTRAINT IF EXISTS "projects_tasks_category_id_fkey";

ALTER TABLE "projects_tasks"
    DROP COLUMN IF EXISTS "category_id";

DROP TABLE IF EXISTS "projects_categories";
