ALTER TABLE "braki_shortages"
    DROP CONSTRAINT "braki_shortages_source_warehouse_order_id_fkey",
    DROP CONSTRAINT "braki_shortages_source_warehouse_order_item_id_fkey";

DROP INDEX "braki_shortages_source_warehouse_order_id_idx";
DROP INDEX "braki_shortages_source_warehouse_order_item_id_key";

ALTER TABLE "braki_shortages"
    DROP COLUMN "source_warehouse_order_id",
    DROP COLUMN "source_warehouse_order_item_id";
