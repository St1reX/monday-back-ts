ALTER TABLE "projects_tasks" RENAME TO "projects";

ALTER TABLE "projects" RENAME CONSTRAINT "projects_tasks_pkey" TO "projects_pkey";

ALTER INDEX IF EXISTS "projects_tasks_status_id_updated_at_idx" RENAME TO "projects_status_id_updated_at_idx";
