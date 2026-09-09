ALTER TABLE "print_jobs"
    ADD COLUMN "warehouse_id" INTEGER;

CREATE INDEX "idx_print_jobs_warehouse_status"
    ON "print_jobs"("warehouse_id", "status_id", "created_at");

ALTER TABLE "print_jobs"
    ADD CONSTRAINT "print_jobs_warehouse_id_fkey"
    FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "print_jobs"
    ADD CONSTRAINT "print_jobs_context_check"
    CHECK (
        ("department_id" IS NOT NULL AND "warehouse_id" IS NULL)
        OR ("department_id" IS NULL AND "warehouse_id" IS NOT NULL)
    );
