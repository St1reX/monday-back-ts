WITH desired_statuses("department_slug", "code", "sort_order", "is_terminal") AS (
    VALUES
        ('progi', 'SHEETS', 10, false),
        ('progi', 'CUTTING_IN_PROGRESS', 20, false),
        ('progi', 'CUT', 30, false),
        ('progi', 'IN_PROGRESS', 40, false),
        ('progi', 'DONE', 50, true),

        ('blotniki', 'CUTTING_IN_PROGRESS', 10, false),
        ('blotniki', 'LASER_CUT', 20, false),
        ('blotniki', 'READY_KAMIONKA', 30, false),
        ('blotniki', 'READY_LASKOWA', 30, false),
        ('blotniki', 'READY_GROSZEK', 30, false),
        ('blotniki', 'WELDING_TODO', 40, false),
        ('blotniki', 'PRESSING_IN_PROGRESS', 50, false),
        ('blotniki', 'PRESSED', 60, false),
        ('blotniki', 'PACKED', 70, true),

        ('opaski', 'CUTTING_IN_PROGRESS', 10, false),
        ('opaski', 'IN_PROGRESS', 20, false),
        ('opaski', 'DONE', 30, false),
        ('opaski', 'PAINTING_IN_PROGRESS', 40, false),
        ('opaski', 'PACKED', 50, true),

        ('ss', 'CUTTING_IN_PROGRESS', 10, false),
        ('ss', 'LASER_CUT', 20, false),
        ('ss', 'READY_KAMIONKA', 30, false),
        ('ss', 'READY_LASKOWA', 30, false),
        ('ss', 'READY_GROSZEK', 30, false),
        ('ss', 'WELDING_TODO', 40, false),
        ('ss', 'PRESSING_IN_PROGRESS', 50, false),
        ('ss', 'PRESSED', 60, false),
        ('ss', 'PACKED', 70, true)
)
UPDATE "workflow_statuses" AS statuses
SET
    "sort_order" = desired_statuses."sort_order",
    "is_terminal" = desired_statuses."is_terminal",
    "active" = true,
    "updated_at" = NOW()
FROM "departments"
JOIN desired_statuses ON desired_statuses."department_slug" = "departments"."slug"
WHERE statuses."scope" = 'department_item'
  AND statuses."department_id" = "departments"."id"
  AND statuses."code" = desired_statuses."code";

DELETE FROM "workflow_statuses"
WHERE "scope" = 'department_item'
  AND "active" = false;
