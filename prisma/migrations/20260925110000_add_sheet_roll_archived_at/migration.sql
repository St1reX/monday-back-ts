ALTER TABLE "sheet_rolls"
    ADD COLUMN "archived_at" TIMESTAMP(3);

CREATE INDEX "sheet_rolls_archived_at_idx" ON "sheet_rolls"("archived_at");
