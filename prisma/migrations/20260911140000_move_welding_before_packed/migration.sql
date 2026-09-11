UPDATE "workflow_statuses" AS statuses
SET
    "sort_order" = CASE statuses."code"
        WHEN 'WELDING_TODO' THEN 70
        WHEN 'PACKED' THEN 80
    END,
    "updated_at" = NOW()
FROM "departments"
WHERE statuses."scope" = 'department_item'
  AND statuses."department_id" = "departments"."id"
  AND "departments"."slug" IN ('blotniki', 'ss')
  AND statuses."code" IN ('WELDING_TODO', 'PACKED');
