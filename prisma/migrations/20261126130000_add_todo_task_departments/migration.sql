CREATE TABLE "todo_task_departments" (
    "task_id" TEXT NOT NULL,
    "department_id" INTEGER NOT NULL,
    CONSTRAINT "todo_task_departments_pkey" PRIMARY KEY ("task_id", "department_id"),
    CONSTRAINT "todo_task_departments_task_id_fkey"
        FOREIGN KEY ("task_id") REFERENCES "todo_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "todo_task_departments_department_id_fkey"
        FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "todo_task_departments_department_id_idx" ON "todo_task_departments"("department_id");
