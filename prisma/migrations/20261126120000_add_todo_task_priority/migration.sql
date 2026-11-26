-- DEFAULT nadaje priorytet 1 również wszystkim istniejącym zadaniom.
ALTER TABLE "todo_tasks"
    ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 1,
    ADD CONSTRAINT "todo_tasks_priority_range" CHECK ("priority" BETWEEN 1 AND 5);
