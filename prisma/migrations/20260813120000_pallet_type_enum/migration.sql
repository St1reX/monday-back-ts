CREATE TYPE "PalletType" AS ENUM ('EuPaleta', 'Skrzynia');

ALTER TABLE "order_pallets"
    ALTER COLUMN "type" TYPE "PalletType"
    USING CASE
        WHEN "type" IS NULL OR TRIM("type") = '' THEN NULL
        WHEN LOWER(TRIM("type")) = LOWER('Skrzynia') THEN 'Skrzynia'::"PalletType"
        ELSE 'EuPaleta'::"PalletType"
    END;
