CREATE TABLE "product_stock_buffer" (
    "product_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "product_stock_buffer_pkey" PRIMARY KEY ("product_id"),
    CONSTRAINT "product_stock_buffer_product_id_fkey"
        FOREIGN KEY ("product_id") REFERENCES "products"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);
