ALTER TABLE "print_jobs"
  ADD COLUMN "shortage_id" INTEGER;

CREATE UNIQUE INDEX "print_jobs_shortage_id_key" ON "print_jobs"("shortage_id");

ALTER TABLE "print_jobs"
  ADD CONSTRAINT "print_jobs_shortage_id_fkey"
    FOREIGN KEY ("shortage_id") REFERENCES "braki_shortages"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
