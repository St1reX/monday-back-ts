DO $$ BEGIN
    CREATE TYPE "AccessLevel" AS ENUM ('read', 'write', 'manage');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "PrintSize" AS ENUM ('small', 'medium', 'large');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "WarehouseOrderType" AS ENUM ('BULK', 'SMALL');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "user_department_access"
    ALTER COLUMN "access_level" DROP DEFAULT,
    ALTER COLUMN "access_level" TYPE "AccessLevel"
        USING LOWER(TRIM("access_level"))::"AccessLevel",
    ALTER COLUMN "access_level" SET DEFAULT 'read';

ALTER TABLE "user_module_access"
    ALTER COLUMN "access_level" DROP DEFAULT,
    ALTER COLUMN "access_level" TYPE "AccessLevel"
        USING LOWER(TRIM("access_level"))::"AccessLevel",
    ALTER COLUMN "access_level" SET DEFAULT 'read';

ALTER TABLE "print_jobs"
    ALTER COLUMN "print_size" DROP DEFAULT,
    ALTER COLUMN "print_size" TYPE "PrintSize"
        USING LOWER(TRIM("print_size"))::"PrintSize",
    ALTER COLUMN "print_size" SET DEFAULT 'medium';

ALTER TABLE "warehouse_orders"
    ALTER COLUMN "order_type" DROP DEFAULT,
    ALTER COLUMN "order_type" TYPE "WarehouseOrderType"
        USING UPPER(TRIM("order_type"))::"WarehouseOrderType",
    ALTER COLUMN "order_type" SET DEFAULT 'BULK';

ALTER TABLE "warehouse_order_packages"
    ALTER COLUMN "label_provider" TYPE "OrderContractorCourier"
        USING LOWER(TRIM("label_provider"))::"OrderContractorCourier";
