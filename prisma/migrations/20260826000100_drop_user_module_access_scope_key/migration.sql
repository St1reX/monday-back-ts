UPDATE "user_module_access" access
SET "department_id" = department."id"
FROM "departments" department
WHERE access."department_id" IS NULL
    AND access."scope_key" LIKE 'department:%'
    AND department."slug" = REPLACE(access."scope_key", 'department:', '');

DELETE FROM "user_module_access" access
USING (
    SELECT
        "user_id",
        "module_id",
        "department_id",
        "scope_key",
        ROW_NUMBER() OVER (
            PARTITION BY "user_id", "module_id", "department_id"
            ORDER BY "updated_at" DESC, "created_at" DESC
        ) AS row_number
    FROM "user_module_access"
    WHERE "department_id" IS NOT NULL
) duplicates
WHERE access."user_id" = duplicates."user_id"
    AND access."module_id" = duplicates."module_id"
    AND access."department_id" = duplicates."department_id"
    AND access."scope_key" = duplicates."scope_key"
    AND duplicates.row_number > 1;

DELETE FROM "user_module_access" access
USING (
    SELECT
        "user_id",
        "module_id",
        "scope_key",
        ROW_NUMBER() OVER (
            PARTITION BY "user_id", "module_id"
            ORDER BY "updated_at" DESC, "created_at" DESC
        ) AS row_number
    FROM "user_module_access"
    WHERE "department_id" IS NULL
) duplicates
WHERE access."user_id" = duplicates."user_id"
    AND access."module_id" = duplicates."module_id"
    AND access."scope_key" = duplicates."scope_key"
    AND access."department_id" IS NULL
    AND duplicates.row_number > 1;

ALTER TABLE "user_module_access" DROP CONSTRAINT "user_module_access_pkey";

CREATE SEQUENCE "user_module_access_id_seq";

ALTER TABLE "user_module_access" ADD COLUMN "id" INTEGER;

UPDATE "user_module_access"
SET "id" = nextval('"user_module_access_id_seq"');

ALTER TABLE "user_module_access" ALTER COLUMN "id" SET DEFAULT nextval('"user_module_access_id_seq"');
ALTER TABLE "user_module_access" ALTER COLUMN "id" SET NOT NULL;
ALTER SEQUENCE "user_module_access_id_seq" OWNED BY "user_module_access"."id";

ALTER TABLE "user_module_access" ADD CONSTRAINT "user_module_access_pkey" PRIMARY KEY ("id");
ALTER TABLE "user_module_access" DROP COLUMN "scope_key";

CREATE UNIQUE INDEX "user_module_access_global_unique"
    ON "user_module_access" ("user_id", "module_id")
    WHERE "department_id" IS NULL;

CREATE UNIQUE INDEX "user_module_access_department_unique"
    ON "user_module_access" ("user_id", "module_id", "department_id")
    WHERE "department_id" IS NOT NULL;
