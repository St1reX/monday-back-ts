ALTER TABLE "order_contractors"
    ADD COLUMN "preferred_courier" TEXT NOT NULL DEFAULT 'gls';

ALTER TABLE "order_contractors"
    ADD CONSTRAINT "order_contractors_preferred_courier_check"
    CHECK ("preferred_courier" IN ('gls', 'inpost'));
