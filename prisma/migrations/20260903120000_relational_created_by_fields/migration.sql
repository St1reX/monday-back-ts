ALTER TABLE "braki_shortages"
    ADD COLUMN IF NOT EXISTS "created_by_id" INTEGER;

ALTER TABLE "warehouse_orders"
    ADD COLUMN IF NOT EXISTS "created_by_id" INTEGER;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
            AND table_name = 'braki_shortages'
            AND column_name = 'created_by'
    ) THEN
        EXECUTE '
            UPDATE "braki_shortages" AS shortage
            SET "created_by_id" = app_user."id"
            FROM "app_users" AS app_user
            WHERE shortage."created_by_id" IS NULL
                AND shortage."created_by" = app_user."username"
        ';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
            AND table_name = 'braki_shortages'
            AND column_name = 'created_by_nick'
    ) THEN
        EXECUTE '
            UPDATE "braki_shortages" AS shortage
            SET "created_by_id" = app_user."id"
            FROM "app_users" AS app_user
            WHERE shortage."created_by_id" IS NULL
                AND shortage."created_by_nick" = app_user."username"
        ';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
            AND table_name = 'warehouse_orders'
            AND column_name = 'created_by'
    ) THEN
        EXECUTE '
            UPDATE "warehouse_orders" AS warehouse_order
            SET "created_by_id" = app_user."id"
            FROM "app_users" AS app_user
            WHERE warehouse_order."created_by_id" IS NULL
                AND warehouse_order."created_by" = app_user."username"
        ';
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'braki_shortages_created_by_id_fkey'
    ) THEN
        ALTER TABLE "braki_shortages"
            ADD CONSTRAINT "braki_shortages_created_by_id_fkey"
            FOREIGN KEY ("created_by_id") REFERENCES "app_users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'warehouse_orders_created_by_id_fkey'
    ) THEN
        ALTER TABLE "warehouse_orders"
            ADD CONSTRAINT "warehouse_orders_created_by_id_fkey"
            FOREIGN KEY ("created_by_id") REFERENCES "app_users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "braki_shortages_created_by_id_idx"
    ON "braki_shortages"("created_by_id");

CREATE INDEX IF NOT EXISTS "warehouse_orders_created_by_id_idx"
    ON "warehouse_orders"("created_by_id");

ALTER TABLE "orders_rel"
    DROP COLUMN IF EXISTS "created_by";

ALTER TABLE "braki_shortages"
    DROP COLUMN IF EXISTS "created_by",
    DROP COLUMN IF EXISTS "created_by_nick";

ALTER TABLE "warehouse_orders"
    DROP COLUMN IF EXISTS "created_by";
