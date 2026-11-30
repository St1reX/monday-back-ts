ALTER TABLE "driver_triggers"
    ALTER COLUMN "department_id" DROP NOT NULL,
    ADD COLUMN "laser_id" INTEGER,
    ADD COLUMN "schedule_days" INTEGER[] NOT NULL DEFAULT '{}',
    ADD COLUMN "schedule_times" TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN "schedule_changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "last_scheduled_slot" TEXT,
    ADD COLUMN "last_scheduled_at" TIMESTAMP(3),
    ADD COLUMN "last_scheduled_transport_count" INTEGER NOT NULL DEFAULT 0;

-- Scheduled rules created before scheduling existed must be configured before activation.
UPDATE "driver_triggers" SET "active" = false WHERE "is_cron_trigger" = true;

ALTER TABLE "driver_triggers"
    ADD CONSTRAINT "driver_triggers_laser_id_fkey" FOREIGN KEY ("laser_id") REFERENCES "lasers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    DROP CONSTRAINT "driver_triggers_limits_check",
    ADD CONSTRAINT "driver_triggers_limits_check" CHECK (
        ("is_cron_trigger" OR "max_pallets" IS NOT NULL OR "max_weight_kg" IS NOT NULL)
        AND ("max_pallets" IS NULL OR "max_pallets" > 0)
        AND ("max_weight_kg" IS NULL OR ("max_weight_kg" > 0 AND "max_weight_kg" < 'Infinity'::DOUBLE PRECISION))
    ),
    ADD CONSTRAINT "driver_triggers_confirmation_type_check" CHECK ("is_cron_trigger" OR "type" = 'container'),
    ADD CONSTRAINT "driver_triggers_department_check" CHECK ("type" = 'cut_parts' OR "department_id" IS NOT NULL),
    ADD CONSTRAINT "driver_triggers_schedule_check" CHECK (
        "schedule_days" <@ ARRAY[1,2,3,4,5,6,7] AND cardinality("schedule_days") <= 7
        AND cardinality("schedule_times") <= 24
        AND (NOT "is_cron_trigger" OR NOT "active" OR
            (cardinality("schedule_days") > 0 AND cardinality("schedule_times") > 0))
    ),
    ADD CONSTRAINT "driver_triggers_cut_laser_check" CHECK (
        NOT "active" OR "type" <> 'cut_parts' OR ("laser_id" IS NOT NULL AND "pickup_production_site_id" IS NOT NULL)
    );

CREATE INDEX "driver_triggers_laser_id_idx" ON "driver_triggers"("laser_id");
CREATE INDEX "driver_triggers_is_cron_trigger_active_priority_id_idx" ON "driver_triggers"("is_cron_trigger", "active", "priority", "id");
