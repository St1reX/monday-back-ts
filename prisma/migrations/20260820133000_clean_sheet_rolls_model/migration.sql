CREATE TYPE "sheet_roll_machine" AS ENUM ('Laser', 'Gilotyna Duża', 'Gilotyna Mała');

INSERT INTO "lasers" ("name", "sort_order")
VALUES
    ('Laser Groszek', 10),
    ('Laser Kamionka', 20),
    ('Laser Groszek Tomek', 30)
ON CONFLICT ("name") DO UPDATE SET
    "active" = true,
    "sort_order" = EXCLUDED."sort_order";

UPDATE "sheet_rolls"
SET
    "received_date" = COALESCE(NULLIF("received_date", ''), CURRENT_DATE::text),
    "weight" = COALESCE("weight", 0),
    "width" = COALESCE("width", 0),
    "thickness" = COALESCE("thickness", 0),
    "hardness" = COALESCE("hardness", 0),
    "laser_id" = COALESCE(
        "laser_id",
        (
            SELECT "id"
            FROM "lasers"
            WHERE "name" = 'Laser Groszek'
            LIMIT 1
        )
    ),
    "machine" = CASE
        WHEN "machine" IN ('Laser', 'Gilotyna Duża', 'Gilotyna Mała') THEN "machine"
        ELSE NULL
    END;

ALTER TABLE "sheet_rolls"
    DROP COLUMN IF EXISTS "tab_key",
    DROP COLUMN IF EXISTS "status",
    DROP COLUMN IF EXISTS "sort_order",
    ALTER COLUMN "received_date" TYPE TIMESTAMP(3) USING COALESCE(NULLIF("received_date", ''), CURRENT_DATE::text)::timestamp,
    ALTER COLUMN "received_date" SET NOT NULL,
    ALTER COLUMN "weight" SET NOT NULL,
    ALTER COLUMN "width" SET NOT NULL,
    ALTER COLUMN "thickness" SET NOT NULL,
    ALTER COLUMN "hardness" SET NOT NULL,
    ALTER COLUMN "laser_id" SET NOT NULL,
    ALTER COLUMN "machine" TYPE "sheet_roll_machine" USING NULLIF("machine", '')::"sheet_roll_machine";

DROP INDEX IF EXISTS "sheet_rolls_tab_key_sort_order_idx";
