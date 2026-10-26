UPDATE "app_modules"
SET
    "name" = CASE "slug"
        WHEN 'lasers' THEN 'Lasery'
        WHEN 'administration' THEN 'Administracja'
        WHEN 'workflow-statuses' THEN 'Statusy workflow'
        WHEN 'order-chat' THEN 'Czat zamówień'
    END,
    "updated_at" = NOW()
WHERE "slug" IN ('lasers', 'administration', 'workflow-statuses', 'order-chat');
