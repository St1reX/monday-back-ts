DROP INDEX "warehouse_order_packing_sessions_warehouse_order_id_user_id_key";

CREATE INDEX "warehouse_order_packing_sessions_warehouse_order_id_user_id_idx"
    ON "warehouse_order_packing_sessions"("warehouse_order_id", "user_id");

CREATE UNIQUE INDEX "warehouse_order_packing_sessions_active_user_key"
    ON "warehouse_order_packing_sessions"("warehouse_order_id", "user_id")
    WHERE "ended_at" IS NULL;
