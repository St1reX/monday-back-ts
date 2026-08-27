DO $$
DECLARE
    canonical_status_id INTEGER;
BEGIN
    SELECT "id"
    INTO canonical_status_id
    FROM "workflow_statuses"
    WHERE "scope" = 'project_task'
      AND "code" = 'in_progress'
      AND "department_id" IS NULL
    ORDER BY "sort_order", "id"
    LIMIT 1;

    IF canonical_status_id IS NULL THEN
        UPDATE "workflow_statuses"
        SET "code" = 'in_progress'
        WHERE "scope" = 'project_task'
          AND "code" = 'inprogress'
          AND "department_id" IS NULL;
    ELSE
        UPDATE "projects_tasks"
        SET "status_id" = canonical_status_id
        WHERE "status_id" IN (
            SELECT "id"
            FROM "workflow_statuses"
            WHERE "scope" = 'project_task'
              AND "code" = 'inprogress'
              AND "department_id" IS NULL
        );

        DELETE FROM "workflow_statuses"
        WHERE "scope" = 'project_task'
          AND "code" = 'inprogress'
          AND "department_id" IS NULL;
    END IF;
END $$;
