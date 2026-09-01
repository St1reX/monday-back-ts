CREATE TYPE "shortage_source" AS ENUM ('browser app', 'mobile app');

ALTER TABLE "braki_shortages"
    DROP COLUMN IF EXISTS "shortage_id",
    DROP COLUMN IF EXISTS "order_id";

ALTER TABLE "braki_shortages"
    ALTER COLUMN "source" TYPE "shortage_source"
    USING (
        CASE lower(btrim("source"))
            WHEN 'browser app' THEN 'browser app'::"shortage_source"
            WHEN 'browser_app' THEN 'browser app'::"shortage_source"
            WHEN 'browser' THEN 'browser app'::"shortage_source"
            WHEN 'mobile app' THEN 'mobile app'::"shortage_source"
            WHEN 'mobile_app' THEN 'mobile app'::"shortage_source"
            WHEN 'mobile' THEN 'mobile app'::"shortage_source"
            ELSE NULL
        END
    );
