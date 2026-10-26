ALTER TABLE "departments" ADD COLUMN "color" TEXT;

UPDATE "departments"
SET "color" = CASE "slug"
    WHEN 'progi' THEN '#1e40af'
    WHEN 'blotniki' THEN '#9d174d'
    WHEN 'ss' THEN '#5b21b6'
    WHEN 'opaski' THEN '#166534'
    ELSE '#64748b'
END
WHERE "color" IS NULL;
