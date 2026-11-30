BEGIN;

CREATE TYPE "MachineType" AS ENUM ('LASER', 'GUILLOTINE');

-- Rename in place: existing identifiers and foreign keys remain valid.
ALTER TABLE "lasers" RENAME TO "machines";
ALTER TABLE "machines" ADD COLUMN "type" "MachineType" NOT NULL DEFAULT 'LASER';
ALTER TABLE "machines" RENAME CONSTRAINT "lasers_pkey" TO "machines_pkey";
ALTER TABLE "machines" RENAME CONSTRAINT "lasers_production_site_id_fkey" TO "machines_production_site_id_fkey";
ALTER INDEX "lasers_name_key" RENAME TO "machines_name_key";
ALTER INDEX "lasers_production_site_id_idx" RENAME TO "machines_production_site_id_idx";
ALTER SEQUENCE "lasers_id_seq" RENAME TO "machines_id_seq";

ALTER TABLE "sheet_rolls" RENAME COLUMN "laser_id" TO "assigned_machine_id";
ALTER TABLE "sheet_rolls" DROP CONSTRAINT "sheet_rolls_laser_id_fkey";
ALTER TABLE "sheet_rolls" ADD CONSTRAINT "sheet_rolls_assigned_machine_id_fkey"
    FOREIGN KEY ("assigned_machine_id") REFERENCES "machines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER INDEX "sheet_rolls_laser_id_idx" RENAME TO "sheet_rolls_assigned_machine_id_idx";
ALTER TABLE "sheet_rolls" ADD COLUMN "installed_machine_id" INTEGER;
ALTER TABLE "sheet_rolls" ADD CONSTRAINT "sheet_rolls_installed_machine_id_fkey"
    FOREIGN KEY ("installed_machine_id") REFERENCES "machines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sheet_rolls_installed_machine_id_idx" ON "sheet_rolls"("installed_machine_id");

-- Existing installations will be selected manually again. Preserve assignment,
-- weight and partial split provenance; clear dates so rolls can be installed again.
UPDATE "sheet_rolls"
SET "install_date" = NULL, "installed_at" = NULL
WHERE "machine" IS NOT NULL OR "install_date" IS NOT NULL OR "installed_at" IS NOT NULL;
ALTER TABLE "sheet_rolls" DROP COLUMN "machine";
DROP TYPE "sheet_roll_machine";

COMMIT;
