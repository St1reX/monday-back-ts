CREATE TABLE "product_production_elements" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "warehouse_position" TEXT,
    "current_stock" INTEGER,
    "quantity_per_product" INTEGER NOT NULL,
    "dxf_file_path" TEXT,
    "dxf_original_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_production_elements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_production_elements_product_id_name_key"
    ON "product_production_elements"("product_id", "name");

CREATE INDEX "product_production_elements_product_id_idx"
    ON "product_production_elements"("product_id");

ALTER TABLE "product_production_elements"
    ADD CONSTRAINT "product_production_elements_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
