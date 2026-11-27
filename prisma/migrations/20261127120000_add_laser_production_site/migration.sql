ALTER TABLE "lasers" ADD COLUMN "production_site_id" INTEGER;

CREATE INDEX "lasers_production_site_id_idx" ON "lasers"("production_site_id");

ALTER TABLE "lasers" ADD CONSTRAINT "lasers_production_site_id_fkey"
    FOREIGN KEY ("production_site_id") REFERENCES "production_sites"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
