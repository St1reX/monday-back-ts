ALTER TABLE "products" ADD COLUMN "thumbnail_path" TEXT;

UPDATE "products"
SET "thumbnail_path" = "image_path"
WHERE "image_path" IS NOT NULL;

UPDATE "products"
SET "image_path" = replace("image_path", '/thumbs/w249h233q100', '')
WHERE "image_path" LIKE 'https://www.bolma.pl/img/thumbs/w249h233q100/%';
