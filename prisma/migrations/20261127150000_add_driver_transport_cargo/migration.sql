CREATE TYPE "driver_transport_type" AS ENUM ('container', 'cut_parts', 'finished_shortages');

ALTER TABLE "driver_triggers"
    ADD COLUMN "type" "driver_transport_type" NOT NULL DEFAULT 'container',
    ADD COLUMN "is_cron_trigger" BOOLEAN NOT NULL DEFAULT false;

-- Existing manual requests contain only a description; their type cannot be inferred.
ALTER TABLE "driver_transports" ADD COLUMN "type" "driver_transport_type";
UPDATE "driver_transports" SET "type" = 'container' WHERE "source" = 'automatic';
CREATE UNIQUE INDEX "driver_transports_id_type_key" ON "driver_transports"("id", "type");

ALTER TABLE "driver_transport_pallets"
    ADD COLUMN "transport_type" "driver_transport_type" NOT NULL DEFAULT 'container',
    ADD COLUMN "released_at" TIMESTAMP(3),
    DROP CONSTRAINT "driver_transport_pallets_transport_id_fkey";
DROP INDEX "driver_transport_pallets_pallet_id_key";
ALTER TABLE "driver_transport_pallets"
    ADD CONSTRAINT "driver_transport_pallets_type_check" CHECK ("transport_type" = 'container'),
    ADD CONSTRAINT "driver_transport_pallets_transport_id_transport_type_fkey"
        FOREIGN KEY ("transport_id", "transport_type") REFERENCES "driver_transports"("id", "type") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Release historical cancellations while retaining their recorded contents.
UPDATE "driver_transport_pallets" AS cargo
SET "released_at" = transport."updated_at"
FROM "driver_transports" AS transport
JOIN "workflow_statuses" AS status ON status."id" = transport."status_id"
WHERE cargo."transport_id" = transport."id" AND status."code" = 'cancelled';

CREATE INDEX "driver_transport_pallets_pallet_id_idx" ON "driver_transport_pallets"("pallet_id");
CREATE UNIQUE INDEX "driver_transport_pallets_reserved_pallet_key"
    ON "driver_transport_pallets"("pallet_id") WHERE "released_at" IS NULL;

CREATE TABLE "driver_transport_order_items" (
    "transport_id" INTEGER NOT NULL,
    "transport_type" "driver_transport_type" NOT NULL DEFAULT 'cut_parts',
    "order_item_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "released_at" TIMESTAMP(3),
    CONSTRAINT "driver_transport_order_items_pkey" PRIMARY KEY ("transport_id", "order_item_id"),
    CONSTRAINT "driver_transport_order_items_type_check" CHECK ("transport_type" = 'cut_parts'),
    CONSTRAINT "driver_transport_order_items_quantity_check" CHECK ("quantity" > 0),
    CONSTRAINT "driver_transport_order_items_transport_id_transport_type_fkey"
        FOREIGN KEY ("transport_id", "transport_type") REFERENCES "driver_transports"("id", "type") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "driver_transport_order_items_order_item_id_fkey"
        FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "driver_transport_order_items_order_item_id_idx" ON "driver_transport_order_items"("order_item_id");
CREATE UNIQUE INDEX "driver_transport_order_items_reserved_item_key"
    ON "driver_transport_order_items"("order_item_id") WHERE "released_at" IS NULL;

CREATE TABLE "driver_transport_shortages" (
    "transport_id" INTEGER NOT NULL,
    "transport_type" "driver_transport_type" NOT NULL,
    "shortage_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "released_at" TIMESTAMP(3),
    CONSTRAINT "driver_transport_shortages_pkey" PRIMARY KEY ("transport_id", "shortage_id"),
    CONSTRAINT "driver_transport_shortages_type_check" CHECK ("transport_type" IN ('cut_parts', 'finished_shortages')),
    CONSTRAINT "driver_transport_shortages_quantity_check" CHECK ("quantity" > 0),
    CONSTRAINT "driver_transport_shortages_transport_id_transport_type_fkey"
        FOREIGN KEY ("transport_id", "transport_type") REFERENCES "driver_transports"("id", "type") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "driver_transport_shortages_shortage_id_fkey"
        FOREIGN KEY ("shortage_id") REFERENCES "braki_shortages"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "driver_transport_shortages_shortage_id_transport_type_idx" ON "driver_transport_shortages"("shortage_id", "transport_type");
CREATE UNIQUE INDEX "driver_transport_shortages_reserved_stage_key"
    ON "driver_transport_shortages"("shortage_id", "transport_type") WHERE "released_at" IS NULL;
