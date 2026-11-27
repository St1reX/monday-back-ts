-- Descriptive requests have no system cargo and are custom transports.
UPDATE "driver_transports" SET "type" = 'custom' WHERE "type" IS NULL;

ALTER TABLE "driver_transports"
    ALTER COLUMN "type" SET NOT NULL,
    ALTER COLUMN "type" SET DEFAULT 'custom',
    ADD CONSTRAINT "driver_transports_custom_source_check" CHECK ("type" <> 'custom' OR "source" = 'manual');

ALTER TABLE "driver_triggers"
    ADD CONSTRAINT "driver_triggers_type_check" CHECK ("type" <> 'custom');
