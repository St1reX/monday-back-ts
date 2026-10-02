ALTER TABLE "braki_shortages" ADD COLUMN "finished_by_id" INTEGER;

CREATE INDEX "braki_shortages_finished_by_id_idx" ON "braki_shortages"("finished_by_id");

ALTER TABLE "braki_shortages"
    ADD CONSTRAINT "braki_shortages_finished_by_id_fkey"
    FOREIGN KEY ("finished_by_id")
    REFERENCES "app_users"("id")
    ON DELETE SET NULL
    ON UPDATE CASCADE;
