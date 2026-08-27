ALTER TABLE "projects_assignees" RENAME COLUMN "task_id" TO "project_id";
ALTER TABLE "projects_comments" RENAME COLUMN "task_id" TO "project_id";
ALTER TABLE "projects_task_reads" RENAME TO "projects_reads";
ALTER TABLE "projects_reads" RENAME COLUMN "task_id" TO "project_id";

ALTER TABLE "projects_assignees" RENAME CONSTRAINT "projects_assignees_task_id_fkey" TO "projects_assignees_project_id_fkey";
ALTER TABLE "projects_comments" RENAME CONSTRAINT "projects_comments_task_id_fkey" TO "projects_comments_project_id_fkey";
ALTER TABLE "projects_reads" RENAME CONSTRAINT "projects_task_reads_pkey" TO "projects_reads_pkey";
ALTER TABLE "projects_reads" RENAME CONSTRAINT "projects_task_reads_task_id_fkey" TO "projects_reads_project_id_fkey";

UPDATE "workflow_statuses"
SET "scope" = 'project'
WHERE "scope" = 'project_task';
