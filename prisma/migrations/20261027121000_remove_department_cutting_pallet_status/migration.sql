ALTER TABLE "departments"
    DROP CONSTRAINT IF EXISTS "departments_cutting_pallet_status_id_fkey";

DROP INDEX IF EXISTS "departments_cutting_pallet_status_id_idx";

ALTER TABLE "departments"
    DROP COLUMN IF EXISTS "cutting_pallet_status_id";
