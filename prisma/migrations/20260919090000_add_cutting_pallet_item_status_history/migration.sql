ALTER TABLE "cutting_pallet_items"
    ADD COLUMN "previous_status" TEXT,
    ADD COLUMN "applied_status" TEXT;

WITH duplicate_assignments AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (
            PARTITION BY "order_item_id"
            ORDER BY "updated_at" DESC, "id" DESC
        ) AS "position"
    FROM "cutting_pallet_items"
    WHERE "order_item_id" IS NOT NULL
)
DELETE FROM "cutting_pallet_items" AS "item"
USING duplicate_assignments
WHERE "item"."id" = duplicate_assignments."id"
  AND duplicate_assignments."position" > 1;

ALTER TABLE "cutting_pallets_rel"
    ADD CONSTRAINT "cutting_pallets_rel_order_id_name_key" UNIQUE ("order_id", "name");

ALTER TABLE "cutting_pallet_items"
    ADD CONSTRAINT "cutting_pallet_items_order_item_id_key" UNIQUE ("order_item_id");
