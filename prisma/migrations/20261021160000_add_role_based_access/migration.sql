CREATE TABLE "app_roles" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_roles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "app_roles_slug_key" ON "app_roles"("slug");

INSERT INTO "app_roles" ("slug", "name", "description")
VALUES ('administrator', 'Administrator', 'Pełny dostęp do systemu.');

ALTER TABLE "app_users" ADD COLUMN "role_id" INTEGER;

UPDATE "app_users"
SET "role_id" = (SELECT "id" FROM "app_roles" WHERE "slug" = 'administrator');

INSERT INTO "user_department_access" ("user_id", "department_id")
SELECT user_row."id", department."id"
FROM "app_users" user_row
CROSS JOIN "departments" department
ON CONFLICT ("user_id", "department_id") DO NOTHING;

CREATE TABLE "role_module_access" (
    "id" SERIAL NOT NULL,
    "role_id" INTEGER NOT NULL,
    "module_id" INTEGER NOT NULL,
    "access_level" "AccessLevel" NOT NULL DEFAULT 'read',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_module_access_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "role_module_access_role_id_module_id_key"
    ON "role_module_access"("role_id", "module_id");
CREATE INDEX "role_module_access_module_id_idx"
    ON "role_module_access"("module_id");

INSERT INTO "role_module_access" ("role_id", "module_id", "access_level")
SELECT role."id", module."id", 'manage'::"AccessLevel"
FROM "app_roles" role
CROSS JOIN "app_modules" module
WHERE role."slug" = 'administrator';

ALTER TABLE "app_users"
    ADD CONSTRAINT "app_users_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "app_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "role_module_access"
    ADD CONSTRAINT "role_module_access_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "app_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_module_access"
    ADD CONSTRAINT "role_module_access_module_id_fkey"
    FOREIGN KEY ("module_id") REFERENCES "app_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_department_access" DROP COLUMN "access_level";
DROP TABLE "user_module_access";

UPDATE "app_users" SET "access_version" = "access_version" + 1;
