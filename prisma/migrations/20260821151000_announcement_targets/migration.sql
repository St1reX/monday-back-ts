CREATE TABLE "announcement_targets" (
    "announcement_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_targets_pkey" PRIMARY KEY ("announcement_id", "user_id")
);

INSERT INTO "announcement_targets" ("announcement_id", "user_id")
SELECT DISTINCT announcement.id, app_user.id
FROM "announcements" announcement
JOIN "app_users" app_user
    ON announcement."target" = app_user."username"
WHERE announcement."target" IS NOT NULL
    AND announcement."target" NOT IN ('', 'all')
ON CONFLICT DO NOTHING;

INSERT INTO "announcement_targets" ("announcement_id", "user_id")
SELECT DISTINCT announcement.id, app_user.id
FROM "announcements" announcement
JOIN "app_users" app_user
    ON announcement."target"::jsonb ? app_user."username"
WHERE announcement."target" IS NOT NULL
    AND announcement."target" LIKE '[%'
ON CONFLICT DO NOTHING;

ALTER TABLE "announcements" DROP COLUMN "target";

CREATE INDEX "announcement_targets_user_id_idx" ON "announcement_targets"("user_id");

ALTER TABLE "announcement_targets"
ADD CONSTRAINT "announcement_targets_announcement_id_fkey"
FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "announcement_targets"
ADD CONSTRAINT "announcement_targets_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "app_users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
