UPDATE "warehouse_orders"
SET "status_id" = active_status."id"
FROM "workflow_statuses" retired_status
JOIN "workflow_statuses" active_status
  ON active_status."scope" = 'warehouse_order'
  AND active_status."code" = 'NEW'
  AND active_status."department_id" IS NULL
WHERE "warehouse_orders"."status_id" = retired_status."id"
  AND retired_status."scope" = 'warehouse_order'
  AND retired_status."code" IN ('WAITING_FOR_LABELS', 'PROBLEM');

UPDATE "workflow_statuses"
SET "active" = false,
    "updated_at" = NOW()
WHERE "scope" = 'warehouse_order'
  AND "code" IN ('WAITING_FOR_LABELS', 'PROBLEM')
  AND "department_id" IS NULL;
