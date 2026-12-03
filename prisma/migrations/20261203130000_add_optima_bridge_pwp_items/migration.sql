CREATE TABLE "optima_bridge_pwp_items" (
    "id" SERIAL NOT NULL,
    "pwp_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "sku_code" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "optima_bridge_pwp_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "optima_bridge_pwp_items_quantity_check" CHECK ("quantity" >= 0)
);

CREATE UNIQUE INDEX "optima_bridge_pwp_items_pwp_id_product_id_key"
    ON "optima_bridge_pwp_items"("pwp_id", "product_id");

ALTER TABLE "optima_bridge_pwp_items" ADD CONSTRAINT "optima_bridge_pwp_items_pwp_id_fkey"
    FOREIGN KEY ("pwp_id") REFERENCES "optima_bridge_pwp"("id") ON DELETE CASCADE ON UPDATE CASCADE;
