ALTER TABLE "products"
    ADD COLUMN "manufacturing" TEXT;

CREATE TABLE "product_dxf_files" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "file_path" TEXT NOT NULL,
    "original_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_dxf_files_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_manufacturing_files" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "file_path" TEXT NOT NULL,
    "original_name" TEXT,
    "mime_type" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_manufacturing_files_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "product_dxf_files_product_id_idx" ON "product_dxf_files"("product_id");
CREATE INDEX "product_manufacturing_files_product_id_idx" ON "product_manufacturing_files"("product_id");

ALTER TABLE "product_dxf_files"
    ADD CONSTRAINT "product_dxf_files_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_manufacturing_files"
    ADD CONSTRAINT "product_manufacturing_files_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
