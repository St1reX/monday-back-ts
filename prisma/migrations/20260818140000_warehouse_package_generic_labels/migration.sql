ALTER TABLE "warehouse_order_packages"
    ADD COLUMN "label_provider" TEXT,
    ADD COLUMN "shipment_id" TEXT,
    ADD COLUMN "tracking_number" TEXT,
    ADD COLUMN "label_path" TEXT,
    ADD COLUMN "label_created_at" TIMESTAMP(3),
    ADD COLUMN "label_metadata" JSONB;

UPDATE "warehouse_order_packages"
SET
    "label_provider" = CASE
        WHEN "gls_label_path" IS NOT NULL OR "gls_parcel_number" IS NOT NULL THEN 'gls'
        ELSE NULL
    END,
    "shipment_id" = "gls_parcel_id",
    "tracking_number" = "gls_parcel_number",
    "label_path" = "gls_label_path",
    "label_created_at" = "gls_label_created_at",
    "label_metadata" = "gls_metadata"
WHERE "gls_label_path" IS NOT NULL
   OR "gls_parcel_number" IS NOT NULL
   OR "gls_parcel_id" IS NOT NULL;
