-- Replace dynamic department/module visibility with explicit recipient assignments.
ALTER TABLE "notification_reads" RENAME TO "notification_assignments";
ALTER TABLE "notification_assignments"
    RENAME CONSTRAINT "notification_reads_pkey" TO "notification_assignments_pkey";
ALTER TABLE "notification_assignments"
    RENAME CONSTRAINT "notification_reads_notification_id_fkey" TO "notification_assignments_notification_id_fkey";
ALTER TABLE "notification_assignments"
    RENAME CONSTRAINT "notification_reads_user_id_fkey" TO "notification_assignments_user_id_fkey";
ALTER INDEX "notification_reads_user_id_read_at_idx"
    RENAME TO "notification_assignments_user_id_read_at_idx";

-- Preserve the audience of already-created notifications under the old visibility rules.
-- Existing read records were retained by the table rename and are not overwritten.
INSERT INTO "notification_assignments" ("notification_id", "user_id", "read_at", "created_at")
SELECT "notification_id", "user_id", NULL, "created_at"
FROM (
    SELECT notification."id" AS "notification_id", app_user."id" AS "user_id", notification."created_at"
    FROM "notifications" AS notification
    CROSS JOIN "app_users" AS app_user
    WHERE notification."department_id" IS NULL
      AND notification."module_id" IS NULL

    UNION

    SELECT notification."id" AS "notification_id", access."user_id" AS "user_id", notification."created_at"
    FROM "notifications" AS notification
    INNER JOIN "user_department_access" AS access
        ON access."department_id" = notification."department_id"
    WHERE notification."module_id" IS NULL

    UNION

    SELECT notification."id" AS "notification_id", access."user_id" AS "user_id", notification."created_at"
    FROM "notifications" AS notification
    INNER JOIN "user_module_access" AS access
        ON access."module_id" = notification."module_id"
    WHERE notification."department_id" IS NULL
) AS recipients
ON CONFLICT ("notification_id", "user_id") DO NOTHING;

ALTER TABLE "notifications"
    DROP CONSTRAINT "notifications_department_id_fkey",
    DROP CONSTRAINT "notifications_module_id_fkey";

DROP INDEX "notifications_department_id_idx";
DROP INDEX "notifications_module_id_idx";
DROP INDEX "notifications_department_id_module_id_created_at_idx";

ALTER TABLE "notifications"
    DROP COLUMN "department_id",
    DROP COLUMN "module_id";
