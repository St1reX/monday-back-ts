ALTER TABLE "products"
    RENAME COLUMN "dimension" TO "manual_dimensions";

ALTER TABLE "products"
    ADD COLUMN "height_cm" DOUBLE PRECISION,
    ADD COLUMN "length_cm" DOUBLE PRECISION,
    ADD COLUMN "width_cm" DOUBLE PRECISION;
