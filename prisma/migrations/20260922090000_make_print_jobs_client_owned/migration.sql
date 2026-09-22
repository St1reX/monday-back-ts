-- Print jobs are transient queue records. They are intentionally reset before
-- making their destination client mandatory and removing duplicated ownership.
UPDATE "warehouse_order_packages" SET "print_job_id" = NULL;
DELETE FROM "print_jobs";

DROP INDEX IF EXISTS "idx_print_jobs_department_status";
DROP INDEX IF EXISTS "idx_print_jobs_warehouse_status";

ALTER TABLE "print_jobs"
  DROP CONSTRAINT IF EXISTS "print_jobs_department_id_fkey",
  DROP CONSTRAINT IF EXISTS "print_jobs_warehouse_id_fkey";

ALTER TABLE "print_jobs"
  DROP COLUMN "department_id",
  DROP COLUMN "warehouse_id";

ALTER TABLE "print_jobs"
  ALTER COLUMN "print_client_id" SET NOT NULL;
