ALTER TABLE "warehouse_orders"
    ALTER COLUMN "no_containers" DROP NOT NULL,
    ALTER COLUMN "no_containers" DROP DEFAULT;

UPDATE "warehouse_orders" AS warehouse_order
SET "no_containers" = NULL
FROM "workflow_statuses" AS workflow_status
WHERE warehouse_order."status_id" = workflow_status."id"
  AND workflow_status."code" IN ('NEW', 'READY_FOR_COLLECTION')
  AND warehouse_order."packing_started_at" IS NULL
  AND warehouse_order."no_containers" = false;
