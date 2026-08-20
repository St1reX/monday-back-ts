DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'braki_shortages'
          AND column_name = 'shortageId'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'braki_shortages'
          AND column_name = 'shortage_id'
    ) THEN
        ALTER TABLE "braki_shortages" RENAME COLUMN "shortageId" TO "shortage_id";
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'braki_shortages'
          AND column_name = 'orderId'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'braki_shortages'
          AND column_name = 'order_id'
    ) THEN
        ALTER TABLE "braki_shortages" RENAME COLUMN "orderId" TO "order_id";
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_class
        WHERE relkind = 'i'
          AND relname = 'braki_shortages_shortageId_key'
    ) AND NOT EXISTS (
        SELECT 1
        FROM pg_class
        WHERE relkind = 'i'
          AND relname = 'braki_shortages_shortage_id_key'
    ) THEN
        ALTER INDEX "braki_shortages_shortageId_key" RENAME TO "braki_shortages_shortage_id_key";
    END IF;
END $$;
