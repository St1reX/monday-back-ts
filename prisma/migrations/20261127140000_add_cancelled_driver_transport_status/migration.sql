INSERT INTO "workflow_statuses" ("scope", "department_id", "code", "label", "color", "icon", "sort_order", "is_default", "is_terminal", "active")
VALUES ('driver_transport', NULL, 'cancelled', 'Anulowany', '#ef4444', 'circle-x', 50, false, true, true)
ON CONFLICT ("scope", "code") WHERE "department_id" IS NULL
DO UPDATE SET "label" = EXCLUDED."label", "color" = EXCLUDED."color", "icon" = EXCLUDED."icon",
    "sort_order" = EXCLUDED."sort_order", "is_default" = EXCLUDED."is_default",
    "is_terminal" = EXCLUDED."is_terminal", "active" = EXCLUDED."active";
