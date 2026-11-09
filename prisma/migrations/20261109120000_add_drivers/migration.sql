-- CreateEnum
CREATE TYPE "driver_transport_source" AS ENUM ('manual', 'automatic');

-- CreateTable
CREATE TABLE "driver_triggers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "department_id" INTEGER NOT NULL,
    "contractor_id" INTEGER,
    "pickup_warehouse_id" INTEGER,
    "pickup_production_site_id" INTEGER,
    "delivery_warehouse_id" INTEGER,
    "delivery_production_site_id" INTEGER,
    "max_pallets" INTEGER,
    "max_weight_kg" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_triggers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_transports" (
    "id" SERIAL NOT NULL,
    "source" "driver_transport_source" NOT NULL,
    "department_id" INTEGER NOT NULL,
    "trigger_id" INTEGER,
    "status_id" INTEGER NOT NULL,
    "created_by_id" INTEGER,
    "driver_id" INTEGER,
    "pickup_warehouse_id" INTEGER,
    "pickup_production_site_id" INTEGER,
    "delivery_warehouse_id" INTEGER,
    "delivery_production_site_id" INTEGER,
    "notes" TEXT,
    "weight_kg" DOUBLE PRECISION,
    "accepted_at" TIMESTAMP(3),
    "picked_up_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_transports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_transport_pallets" (
    "transport_id" INTEGER NOT NULL,
    "pallet_id" INTEGER NOT NULL,
    "weight_kg" DOUBLE PRECISION,

    CONSTRAINT "driver_transport_pallets_pkey" PRIMARY KEY ("transport_id","pallet_id")
);

-- CreateIndex
CREATE INDEX "driver_triggers_department_id_active_priority_id_idx" ON "driver_triggers"("department_id", "active", "priority", "id");

-- CreateIndex
CREATE INDEX "driver_triggers_contractor_id_idx" ON "driver_triggers"("contractor_id");

-- CreateIndex
CREATE INDEX "driver_triggers_pickup_warehouse_id_idx" ON "driver_triggers"("pickup_warehouse_id");

-- CreateIndex
CREATE INDEX "driver_triggers_pickup_production_site_id_idx" ON "driver_triggers"("pickup_production_site_id");

-- CreateIndex
CREATE INDEX "driver_triggers_delivery_warehouse_id_idx" ON "driver_triggers"("delivery_warehouse_id");

-- CreateIndex
CREATE INDEX "driver_triggers_delivery_production_site_id_idx" ON "driver_triggers"("delivery_production_site_id");

-- CreateIndex
CREATE INDEX "driver_transports_status_id_created_at_idx" ON "driver_transports"("status_id", "created_at");

-- CreateIndex
CREATE INDEX "driver_transports_driver_id_status_id_idx" ON "driver_transports"("driver_id", "status_id");

-- CreateIndex
CREATE INDEX "driver_transports_department_id_idx" ON "driver_transports"("department_id");

-- CreateIndex
CREATE INDEX "driver_transports_trigger_id_idx" ON "driver_transports"("trigger_id");

-- CreateIndex
CREATE INDEX "driver_transports_created_by_id_idx" ON "driver_transports"("created_by_id");

-- CreateIndex
CREATE INDEX "driver_transports_pickup_warehouse_id_idx" ON "driver_transports"("pickup_warehouse_id");

-- CreateIndex
CREATE INDEX "driver_transports_pickup_production_site_id_idx" ON "driver_transports"("pickup_production_site_id");

-- CreateIndex
CREATE INDEX "driver_transports_delivery_warehouse_id_idx" ON "driver_transports"("delivery_warehouse_id");

-- CreateIndex
CREATE INDEX "driver_transports_delivery_production_site_id_idx" ON "driver_transports"("delivery_production_site_id");

-- CreateIndex
CREATE UNIQUE INDEX "driver_transport_pallets_pallet_id_key" ON "driver_transport_pallets"("pallet_id");

-- AddForeignKey
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_contractor_id_fkey" FOREIGN KEY ("contractor_id") REFERENCES "order_contractors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_pickup_warehouse_id_fkey" FOREIGN KEY ("pickup_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_pickup_production_site_id_fkey" FOREIGN KEY ("pickup_production_site_id") REFERENCES "production_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_delivery_warehouse_id_fkey" FOREIGN KEY ("delivery_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_delivery_production_site_id_fkey" FOREIGN KEY ("delivery_production_site_id") REFERENCES "production_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_trigger_id_fkey" FOREIGN KEY ("trigger_id") REFERENCES "driver_triggers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "workflow_statuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_pickup_warehouse_id_fkey" FOREIGN KEY ("pickup_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_pickup_production_site_id_fkey" FOREIGN KEY ("pickup_production_site_id") REFERENCES "production_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_delivery_warehouse_id_fkey" FOREIGN KEY ("delivery_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_delivery_production_site_id_fkey" FOREIGN KEY ("delivery_production_site_id") REFERENCES "production_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transport_pallets" ADD CONSTRAINT "driver_transport_pallets_transport_id_fkey" FOREIGN KEY ("transport_id") REFERENCES "driver_transports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_transport_pallets" ADD CONSTRAINT "driver_transport_pallets_pallet_id_fkey" FOREIGN KEY ("pallet_id") REFERENCES "order_pallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A location is either a warehouse or a production site, never both.
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_pickup_location_check"
    CHECK (num_nonnulls("pickup_warehouse_id", "pickup_production_site_id") = 1);
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_delivery_location_check"
    CHECK (num_nonnulls("delivery_warehouse_id", "delivery_production_site_id") = 1);
ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_different_locations_check"
    CHECK (
        ("pickup_warehouse_id" IS NULL OR "delivery_warehouse_id" IS NULL OR "pickup_warehouse_id" <> "delivery_warehouse_id")
        AND ("pickup_production_site_id" IS NULL OR "delivery_production_site_id" IS NULL OR "pickup_production_site_id" <> "delivery_production_site_id")
    );
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_pickup_location_check"
    CHECK (num_nonnulls("pickup_warehouse_id", "pickup_production_site_id") = 1);
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_delivery_location_check"
    CHECK (num_nonnulls("delivery_warehouse_id", "delivery_production_site_id") = 1);
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_different_locations_check"
    CHECK (
        ("pickup_warehouse_id" IS NULL OR "delivery_warehouse_id" IS NULL OR "pickup_warehouse_id" <> "delivery_warehouse_id")
        AND ("pickup_production_site_id" IS NULL OR "delivery_production_site_id" IS NULL OR "pickup_production_site_id" <> "delivery_production_site_id")
    );

ALTER TABLE "driver_triggers" ADD CONSTRAINT "driver_triggers_limits_check"
    CHECK (
        ("max_pallets" IS NOT NULL OR "max_weight_kg" IS NOT NULL)
        AND ("max_pallets" IS NULL OR "max_pallets" > 0)
        AND ("max_weight_kg" IS NULL OR ("max_weight_kg" > 0 AND "max_weight_kg" < 'Infinity'::DOUBLE PRECISION))
    );

ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_source_check"
    CHECK (("source" = 'manual' AND "trigger_id" IS NULL) OR ("source" = 'automatic' AND "trigger_id" IS NOT NULL));
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_acceptance_check"
    CHECK (("driver_id" IS NULL) = ("accepted_at" IS NULL));
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_dates_check"
    CHECK (
        ("picked_up_at" IS NULL OR ("accepted_at" IS NOT NULL AND "picked_up_at" >= "accepted_at"))
        AND ("delivered_at" IS NULL OR ("picked_up_at" IS NOT NULL AND "delivered_at" >= "picked_up_at"))
    );
ALTER TABLE "driver_transports" ADD CONSTRAINT "driver_transports_weight_check"
    CHECK ("weight_kg" IS NULL OR ("weight_kg" >= 0 AND "weight_kg" < 'Infinity'::DOUBLE PRECISION));
ALTER TABLE "driver_transport_pallets" ADD CONSTRAINT "driver_transport_pallets_weight_check"
    CHECK ("weight_kg" IS NULL OR ("weight_kg" >= 0 AND "weight_kg" < 'Infinity'::DOUBLE PRECISION));

-- Configure existing installations as well as databases created through bootstrap.
INSERT INTO "app_modules" ("slug", "name", "description", "active", "sort_order")
VALUES ('drivers', 'Kierowcy', 'Zlecenia transportowe i wyzwalacze', true, 160)
ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name", "description" = EXCLUDED."description",
    "active" = true, "sort_order" = EXCLUDED."sort_order", "updated_at" = CURRENT_TIMESTAMP;

INSERT INTO "app_roles" ("slug", "name", "description")
VALUES ('driver', 'Kierowca', 'Przyjmowanie, odbiór i dostawa transportów.')
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "role_module_access" ("role_id", "module_id", "access_level")
SELECT role."id", module."id",
    CASE WHEN role."slug" = 'administrator' THEN 'manage'::"AccessLevel" ELSE 'write'::"AccessLevel" END
FROM "app_roles" role
CROSS JOIN "app_modules" module
WHERE role."slug" IN ('administrator', 'driver') AND module."slug" = 'drivers'
ON CONFLICT ("role_id", "module_id") DO UPDATE SET
    "access_level" = EXCLUDED."access_level", "updated_at" = CURRENT_TIMESTAMP;

UPDATE "app_users" SET "access_version" = "access_version" + 1
WHERE "role_id" IN (SELECT "id" FROM "app_roles" WHERE "slug" IN ('administrator', 'driver'));

INSERT INTO "workflow_statuses" (
    "scope", "department_id", "code", "label", "color", "icon", "sort_order",
    "is_default", "is_terminal", "active"
)
VALUES
    ('driver_transport', NULL, 'pending', 'Oczekuje na kierowcę', '#f59e0b', 'truck', 10, true, false, true),
    ('driver_transport', NULL, 'accepted', 'Przyjęty przez kierowcę', '#2563eb', 'user-check', 20, false, false, true),
    ('driver_transport', NULL, 'picked_up', 'Odebrany', '#7c3aed', 'route', 30, false, false, true),
    ('driver_transport', NULL, 'delivered', 'Dostarczony', '#10b981', 'check-circle-2', 40, false, true, true)
ON CONFLICT ("scope", "code") WHERE "department_id" IS NULL DO NOTHING;
