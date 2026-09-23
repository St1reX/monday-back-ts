ALTER TABLE "warehouses"
    ADD COLUMN "latitude" DOUBLE PRECISION,
    ADD COLUMN "longitude" DOUBLE PRECISION;

CREATE TABLE "production_sites" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortcut" TEXT,
    "street" TEXT,
    "building_number" TEXT,
    "city" TEXT,
    "postal_code" TEXT,
    "country_code" TEXT NOT NULL DEFAULT 'PL',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "active" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_sites_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "production_sites_slug_key" ON "production_sites"("slug");

INSERT INTO "app_modules" ("slug", "name", "description", "sort_order")
VALUES ('locations', 'Lokalizacje', 'Magazyny i zakłady produkcyjne', 150)
ON CONFLICT ("slug") DO NOTHING;
