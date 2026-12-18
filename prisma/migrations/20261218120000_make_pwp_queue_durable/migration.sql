BEGIN;

ALTER TABLE "optima_bridge_pwp"
    ADD COLUMN "bridge_operation_id" TEXT,
    ADD COLUMN "warehouse_code" TEXT,
    ADD COLUMN "update_local_stock" BOOLEAN,
    ADD COLUMN "bridge_completed_at" TIMESTAMP(3),
    ADD COLUMN "next_attempt_at" TIMESTAMP(3),
    ADD COLUMN "lease_token" TEXT,
    ADD COLUMN "failure_count" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "poll_count" INTEGER NOT NULL DEFAULT 0;

UPDATE "optima_bridge_pwp" AS "pwp"
SET "bridge_operation_id" = "operation_id",
    "update_local_stock" = CASE
        WHEN "kind" = 'set' AND "state" IN ('Queued', 'Validating', 'CreatingPwp')
            AND EXISTS (SELECT 1 FROM "optima_bridge_pwp_items" WHERE "pwp_id" = "pwp"."id")
        THEN true
        ELSE NULL
    END,
    "next_attempt_at" = CASE
        WHEN "state" IN ('Queued', 'Validating', 'CreatingPwp') THEN timezone('UTC', CURRENT_TIMESTAMP)
        ELSE NULL
    END;

CREATE UNIQUE INDEX "optima_bridge_pwp_bridge_operation_id_key" ON "optima_bridge_pwp"("bridge_operation_id");
CREATE INDEX "optima_bridge_pwp_next_attempt_at_id_idx" ON "optima_bridge_pwp"("next_attempt_at", "id");

COMMIT;
