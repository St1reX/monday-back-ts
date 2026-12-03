-- One DO statement is atomic without an explicit BEGIN/COMMIT transaction.
-- On failure PostgreSQL rolls back this statement before Prisma records the error.
DO $$
DECLARE
    invalid_count BIGINT;
    invalid_orders TEXT;
BEGIN
    -- Keep validation and backfill consistent even if another connection writes data.
    LOCK TABLE "warehouse_orders" IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE "order_contractors" IN SHARE ROW EXCLUSIVE MODE;

    -- Preserve an existing test contractor, including all of its current details.
    INSERT INTO "order_contractors"
        ("name", "email", "country", "preferred_courier", "active", "sort_order")
    VALUES ('test', 'test@example.invalid', 'PL', 'gls', false, 0)
    ON CONFLICT ("name") DO NOTHING;

    -- Explicit mapping for historical orders previously assigned to "Inne".
    UPDATE "warehouse_orders"
    SET "company" = 'test'
    WHERE "company" = 'Inne';

    -- Match exact names, including inactive contractors for historical orders.
    SELECT COUNT(*) INTO invalid_count
    FROM "warehouse_orders" AS warehouse_order
    LEFT JOIN "order_contractors" AS contractor ON contractor."name" = warehouse_order."company"
    WHERE contractor."id" IS NULL
      AND (warehouse_order."order_type" <> 'INTERNAL'
           OR NULLIF(BTRIM(warehouse_order."company"), '') IS NOT NULL);

    IF invalid_count > 0 THEN
        SELECT STRING_AGG(
            FORMAT('id=%s, number=%L, company=%L', invalid_order."id", invalid_order."order_number", invalid_order."company"),
            E'\n' ORDER BY invalid_order."id"
        ) INTO invalid_orders
        FROM (
            SELECT warehouse_order."id", warehouse_order."order_number", warehouse_order."company"
            FROM "warehouse_orders" AS warehouse_order
            LEFT JOIN "order_contractors" AS contractor ON contractor."name" = warehouse_order."company"
            WHERE contractor."id" IS NULL
              AND (warehouse_order."order_type" <> 'INTERNAL'
                   OR NULLIF(BTRIM(warehouse_order."company"), '') IS NOT NULL)
            ORDER BY warehouse_order."id"
            LIMIT 50
        ) AS invalid_order;

        RAISE EXCEPTION USING
            MESSAGE = FORMAT('Cannot migrate warehouse contractors: %s orders have no exact contractor match.', invalid_count),
            DETAIL = invalid_orders,
            HINT = 'Correct company names or explicitly add missing contractors, then retry. Details show the first 50 orders.';
    END IF;

    ALTER TABLE "warehouse_orders" ADD COLUMN "contractor_id" INTEGER;

    UPDATE "warehouse_orders" AS warehouse_order
    SET "contractor_id" = contractor."id"
    FROM "order_contractors" AS contractor
    WHERE contractor."name" = warehouse_order."company";

    ALTER TABLE "warehouse_orders"
        ADD CONSTRAINT "warehouse_orders_contractor_id_fkey"
        FOREIGN KEY ("contractor_id") REFERENCES "order_contractors"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE;

    -- Only internal orders may have no contractor. Prisma cannot express this CHECK.
    ALTER TABLE "warehouse_orders"
        ADD CONSTRAINT "warehouse_orders_external_contractor_required"
        CHECK ("order_type" = 'INTERNAL' OR "contractor_id" IS NOT NULL);

    CREATE INDEX "warehouse_orders_contractor_id_idx" ON "warehouse_orders"("contractor_id");

    -- Drop the free-text source only after validation, backfill and constraints succeed.
    ALTER TABLE "warehouse_orders" DROP COLUMN "company";
END;
$$;
