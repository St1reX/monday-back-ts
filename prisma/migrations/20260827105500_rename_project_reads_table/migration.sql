DO $$
BEGIN
    IF to_regclass('public.projects_task_reads') IS NOT NULL
       AND to_regclass('public.projects_reads') IS NULL THEN
        ALTER TABLE "projects_task_reads" RENAME TO "projects_reads";
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'projects_task_reads_pkey'
    ) THEN
        ALTER TABLE "projects_reads" RENAME CONSTRAINT "projects_task_reads_pkey" TO "projects_reads_pkey";
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'projects_task_reads_task_id_fkey'
    ) THEN
        ALTER TABLE "projects_reads" RENAME CONSTRAINT "projects_task_reads_task_id_fkey" TO "projects_reads_project_id_fkey";
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'projects_task_reads_user_id_fkey'
    ) THEN
        ALTER TABLE "projects_reads" RENAME CONSTRAINT "projects_task_reads_user_id_fkey" TO "projects_reads_user_id_fkey";
    END IF;
END $$;
