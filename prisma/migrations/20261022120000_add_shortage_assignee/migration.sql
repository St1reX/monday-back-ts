ALTER TABLE "braki_shortages" ADD COLUMN "assigned_to_id" INTEGER;

ALTER TABLE "braki_shortages"
ADD CONSTRAINT "braki_shortages_assigned_to_id_fkey"
FOREIGN KEY ("assigned_to_id") REFERENCES "app_users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "braki_shortages_assigned_to_id_idx" ON "braki_shortages"("assigned_to_id");
