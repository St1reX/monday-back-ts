-- Print clients are recreated for their new production-site or warehouse assignment.
-- Deleting them also removes their transient print jobs through the cascade FK.
UPDATE "warehouse_order_packages" SET "print_job_id" = NULL;
DELETE FROM "print_clients";

DROP INDEX IF EXISTS "print_clients_department_id_idx";
DROP INDEX IF EXISTS "idx_print_jobs_client_status";

ALTER TABLE "print_jobs"
    DROP CONSTRAINT IF EXISTS "print_jobs_claimed_by_client_id_fkey",
    DROP COLUMN "claimed_by_client_id";

ALTER TABLE "print_clients"
    DROP CONSTRAINT IF EXISTS "print_clients_department_id_fkey",
    DROP CONSTRAINT IF EXISTS "print_clients_context_check",
    DROP COLUMN "department_id",
    ADD COLUMN "production_site_id" INTEGER;

ALTER TABLE "print_clients"
    ADD CONSTRAINT "print_clients_production_site_id_fkey"
    FOREIGN KEY ("production_site_id") REFERENCES "production_sites"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "print_clients"
    ADD CONSTRAINT "print_clients_context_check"
    CHECK (("production_site_id" IS NOT NULL) <> ("warehouse_id" IS NOT NULL));

CREATE INDEX "print_clients_production_site_id_idx"
    ON "print_clients"("production_site_id");

CREATE INDEX "idx_print_jobs_client_status"
    ON "print_jobs"("print_client_id", "status_id", "created_at");
