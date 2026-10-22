DELETE FROM "role_module_access"
WHERE "module_id" = (
    SELECT "id"
    FROM "app_modules"
    WHERE "slug" = 'notifications'
);

DELETE FROM "app_modules"
WHERE "slug" = 'notifications';

UPDATE "app_modules"
SET "slug" = CASE "slug"
    WHEN 'laser' THEN 'lasers'
    WHEN 'admin-users' THEN 'administration'
    WHEN 'statuses' THEN 'workflow-statuses'
    WHEN 'chat' THEN 'order-chat'
END
WHERE "slug" IN ('laser', 'admin-users', 'statuses', 'chat');

UPDATE "app_users"
SET "access_version" = "access_version" + 1;
