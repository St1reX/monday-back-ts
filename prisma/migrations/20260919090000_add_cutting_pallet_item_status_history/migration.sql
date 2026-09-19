ALTER TABLE "cutting_pallet_items"
    ADD COLUMN "previous_status" TEXT,
    ADD COLUMN "applied_status" TEXT;

ALTER TABLE "cutting_pallets_rel"
    ADD CONSTRAINT "cutting_pallets_rel_order_id_name_key" UNIQUE ("order_id", "name");

ALTER TABLE "cutting_pallet_items"
    ADD CONSTRAINT "cutting_pallet_items_order_item_id_key" UNIQUE ("order_item_id");
