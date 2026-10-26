ALTER TABLE "lasers"
  ADD COLUMN "color" TEXT;

UPDATE "lasers"
SET "color" = CASE "name"
  WHEN 'Laser Groszek' THEN '#0c6e51'
  WHEN 'Laser Kamionka' THEN '#98600a'
  WHEN 'Laser Groszek Tomek' THEN '#6439a4'
  ELSE "color"
END;
