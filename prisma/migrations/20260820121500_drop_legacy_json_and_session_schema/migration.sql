ALTER TABLE "sheet_rolls"
    DROP COLUMN IF EXISTS "payload";

ALTER TABLE "print_jobs"
    DROP COLUMN IF EXISTS "payload_json";

ALTER TABLE "chat_private_messages"
    DROP COLUMN IF EXISTS "attachments",
    DROP COLUMN IF EXISTS "metadata";

ALTER TABLE "chat_order_messages"
    DROP COLUMN IF EXISTS "attachments",
    DROP COLUMN IF EXISTS "metadata";

ALTER TABLE "chat_group_messages"
    DROP COLUMN IF EXISTS "attachments",
    DROP COLUMN IF EXISTS "metadata";

ALTER TABLE "products"
    DROP COLUMN IF EXISTS "manufacturing",
    DROP COLUMN IF EXISTS "source_details";

ALTER TABLE "orders_rel"
    DROP CONSTRAINT IF EXISTS "orders_rel_legacy_tab_legacy_id_type_key",
    DROP COLUMN IF EXISTS "legacy_tab",
    DROP COLUMN IF EXISTS "legacy_id";

ALTER TABLE "warehouse_order_packages"
    DROP COLUMN IF EXISTS "label_metadata";

ALTER TABLE "order_pallets"
    DROP COLUMN IF EXISTS "metadata";

ALTER TABLE "cutting_pallets_rel"
    DROP CONSTRAINT IF EXISTS "cutting_pallets_rel_legacy_tab_name_key",
    DROP COLUMN IF EXISTS "legacy_id",
    DROP COLUMN IF EXISTS "legacy_tab",
    DROP COLUMN IF EXISTS "metadata";

ALTER TABLE "cutting_pallet_items"
    DROP COLUMN IF EXISTS "legacy_item_id",
    DROP COLUMN IF EXISTS "source_index",
    DROP COLUMN IF EXISTS "previous_status",
    DROP COLUMN IF EXISTS "payload";

DROP TABLE IF EXISTS "sessions";

DROP TABLE IF EXISTS "remember_me_tokens";

DROP TABLE IF EXISTS "order_notifications";

DROP TABLE IF EXISTS "ticket_assignees";
