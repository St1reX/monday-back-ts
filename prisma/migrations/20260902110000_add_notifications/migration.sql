CREATE TYPE "notification_type" AS ENUM ('info', 'success', 'warning', 'error');

CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "department_id" INTEGER,
    "module_id" INTEGER,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "type" "notification_type" NOT NULL DEFAULT 'info',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notification_reads" (
    "notification_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("notification_id", "user_id")
);

CREATE INDEX "notifications_department_id_idx" ON "notifications"("department_id");
CREATE INDEX "notifications_module_id_idx" ON "notifications"("module_id");
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");
CREATE INDEX "notifications_department_id_module_id_created_at_idx" ON "notifications"("department_id", "module_id", "created_at");
CREATE INDEX "notification_reads_user_id_read_at_idx" ON "notification_reads"("user_id", "read_at");

ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_department_id_fkey"
FOREIGN KEY ("department_id") REFERENCES "departments"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_module_id_fkey"
FOREIGN KEY ("module_id") REFERENCES "app_modules"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_reads"
ADD CONSTRAINT "notification_reads_notification_id_fkey"
FOREIGN KEY ("notification_id") REFERENCES "notifications"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_reads"
ADD CONSTRAINT "notification_reads_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "app_users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
