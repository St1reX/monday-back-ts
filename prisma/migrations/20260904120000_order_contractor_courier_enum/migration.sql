DO $$ BEGIN
    CREATE TYPE "OrderContractorCourier" AS ENUM ('gls', 'inpost');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "order_contractors"
    DROP CONSTRAINT IF EXISTS "order_contractors_preferred_courier_check";

ALTER TABLE "order_contractors"
    ALTER COLUMN "preferred_courier" DROP DEFAULT,
    ALTER COLUMN "preferred_courier" TYPE "OrderContractorCourier"
        USING "preferred_courier"::"OrderContractorCourier",
    ALTER COLUMN "preferred_courier" SET DEFAULT 'gls';
