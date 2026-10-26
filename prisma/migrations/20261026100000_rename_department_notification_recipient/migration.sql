ALTER TABLE "departments"
  RENAME COLUMN "supervisor_user_id" TO "notification_recipient_user_id";

ALTER INDEX "departments_supervisor_user_id_idx"
  RENAME TO "departments_notification_recipient_user_id_idx";

ALTER TABLE "departments"
  RENAME CONSTRAINT "departments_supervisor_user_id_fkey"
  TO "departments_notification_recipient_user_id_fkey";
