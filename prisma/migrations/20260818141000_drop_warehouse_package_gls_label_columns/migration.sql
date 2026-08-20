ALTER TABLE "warehouse_order_packages"
    DROP COLUMN IF EXISTS "gls_parcel_id",
    DROP COLUMN IF EXISTS "gls_parcel_number",
    DROP COLUMN IF EXISTS "gls_label_path",
    DROP COLUMN IF EXISTS "gls_label_created_at",
    DROP COLUMN IF EXISTS "gls_metadata";
