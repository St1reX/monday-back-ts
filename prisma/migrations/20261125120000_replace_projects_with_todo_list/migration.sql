BEGIN;

-- Zgodnie z decyzją: dotychczasowe projekty usuwamy, bez przenoszenia do listy zadań.
DELETE FROM "projects";
DROP TABLE "projects_comments";
DROP TABLE "projects_reads";

ALTER TABLE "projects" DROP CONSTRAINT "projects_tasks_status_id_fkey";
DROP INDEX "projects_status_id_updated_at_idx";
ALTER TABLE "projects" DROP COLUMN "status_id", DROP COLUMN "description";
ALTER TABLE "projects" RENAME COLUMN "title" TO "text";
ALTER TABLE "projects" ADD COLUMN "is_done" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "is_archived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "projects" RENAME TO "todo_tasks";
ALTER TABLE "todo_tasks" RENAME CONSTRAINT "projects_pkey" TO "todo_tasks_pkey";
ALTER TABLE "todo_tasks" RENAME CONSTRAINT "projects_tasks_created_by_fkey" TO "todo_tasks_created_by_fkey";
ALTER TABLE "todo_tasks" ADD CONSTRAINT "todo_tasks_archived_requires_done"
    CHECK (NOT "is_archived" OR "is_done");
CREATE INDEX "todo_tasks_is_archived_is_done_created_at_idx"
    ON "todo_tasks"("is_archived", "is_done", "created_at");

ALTER TABLE "projects_assignees" RENAME TO "todo_task_assignees";
ALTER TABLE "todo_task_assignees" RENAME COLUMN "project_id" TO "task_id";
ALTER TABLE "todo_task_assignees" RENAME CONSTRAINT "projects_assignees_pkey" TO "todo_task_assignees_pkey";
ALTER TABLE "todo_task_assignees" RENAME CONSTRAINT "projects_assignees_project_id_fkey" TO "todo_task_assignees_task_id_fkey";
ALTER TABLE "todo_task_assignees" RENAME CONSTRAINT "projects_assignees_user_id_fkey" TO "todo_task_assignees_user_id_fkey";
ALTER TABLE "todo_task_assignees" RENAME CONSTRAINT "projects_assignees_assigned_by_fkey" TO "todo_task_assignees_assigned_by_fkey";

DELETE FROM "workflow_statuses" WHERE "scope" IN ('project', 'project_task');

-- Uprawnienia wskazują ID modułu, więc zmiana sluga zachowuje dostęp ról.
-- Sesje przechowują stare slugi: ich wersja musi zostać unieważniona.
UPDATE "app_users" SET "access_version" = "access_version" + 1
WHERE "role_id" IN (
    SELECT access."role_id" FROM "role_module_access" AS access
    JOIN "app_modules" AS module ON module."id" = access."module_id"
    WHERE module."slug" = 'projects'
);

UPDATE "app_modules"
SET "slug" = 'todo-list', "name" = 'Lista zadań',
    "description" = 'Zadania do zrobienia i przypisania', "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'projects';

COMMIT;
