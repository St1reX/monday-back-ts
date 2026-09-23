ALTER TABLE "warehouse_order_packages"
    ADD COLUMN "errors" JSONB NOT NULL DEFAULT '[]';
