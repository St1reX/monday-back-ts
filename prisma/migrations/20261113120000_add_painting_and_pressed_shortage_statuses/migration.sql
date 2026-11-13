INSERT INTO "workflow_statuses" (
    "scope",
    "code",
    "label",
    "color",
    "sort_order",
    "active",
    "updated_at"
)
VALUES
    ('shortage', 'PRESSED', 'Wytłoczone', '#0f766e', 45, true, NOW()),
    ('shortage', 'TO_PAINT', 'Do malowania', '#7c3aed', 46, true, NOW())
ON CONFLICT ("scope", "code")
WHERE "department_id" IS NULL
DO NOTHING;
