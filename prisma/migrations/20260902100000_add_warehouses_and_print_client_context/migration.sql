CREATE TABLE "warehouses" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortcut" TEXT,
    "street" TEXT,
    "building_number" TEXT,
    "city" TEXT,
    "postal_code" TEXT,
    "country_code" TEXT NOT NULL DEFAULT 'PL',
    "active" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "warehouses_slug_key" ON "warehouses"("slug");

ALTER TABLE "print_clients"
    ADD COLUMN "warehouse_id" INTEGER,
    ALTER COLUMN "department_id" DROP NOT NULL;

CREATE INDEX "print_clients_department_id_idx" ON "print_clients"("department_id");
CREATE INDEX "print_clients_warehouse_id_idx" ON "print_clients"("warehouse_id");

ALTER TABLE "print_clients"
    ADD CONSTRAINT "print_clients_warehouse_id_fkey"
    FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "print_clients"
    ADD CONSTRAINT "print_clients_context_check"
    CHECK (
        ("department_id" IS NOT NULL AND "warehouse_id" IS NULL)
        OR ("department_id" IS NULL AND "warehouse_id" IS NOT NULL)
    );
