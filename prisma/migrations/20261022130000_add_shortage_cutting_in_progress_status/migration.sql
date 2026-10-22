INSERT INTO "workflow_statuses" (
    "scope",
    "code",
    "label",
    "color",
    "icon",
    "sort_order",
    "is_default",
    "is_terminal",
    "active",
    "updated_at"
)
VALUES (
    'shortage',
    'CUTTING_IN_PROGRESS',
    'W trakcie cięcia',
    '#2563eb',
    NULL,
    30,
    false,
    false,
    true,
    NOW()
)
ON CONFLICT ("scope", "code")
WHERE "department_id" IS NULL
DO UPDATE SET
    "label" = EXCLUDED."label",
    "sort_order" = EXCLUDED."sort_order",
    "is_default" = EXCLUDED."is_default",
    "is_terminal" = EXCLUDED."is_terminal",
    "active" = true,
    "updated_at" = NOW();

UPDATE "workflow_statuses"
SET
    "sort_order" = CASE "code"
        WHEN 'CUT' THEN 40
        WHEN 'DONE' THEN 50
    END,
    "updated_at" = NOW()
WHERE "scope" = 'shortage'
  AND "department_id" IS NULL
  AND "code" IN ('CUT', 'DONE');
