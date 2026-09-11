DELETE FROM "user_module_access" access
USING (
    SELECT
        "user_id",
        "module_id",
        ROW_NUMBER() OVER (
            PARTITION BY "user_id", "module_id"
            ORDER BY "updated_at" DESC, "created_at" DESC, "id" DESC
        ) AS row_number
    FROM "user_module_access"
) duplicates
WHERE access."user_id" = duplicates."user_id"
    AND access."module_id" = duplicates."module_id"
    AND duplicates.row_number > 1;

DROP INDEX IF EXISTS "user_module_access_global_unique";
DROP INDEX IF EXISTS "user_module_access_department_unique";
ALTER TABLE "user_module_access" DROP CONSTRAINT IF EXISTS "user_module_access_department_id_fkey";
ALTER TABLE "user_module_access" DROP COLUMN "department_id";
CREATE UNIQUE INDEX "user_module_access_user_id_module_id_key"
    ON "user_module_access" ("user_id", "module_id");
