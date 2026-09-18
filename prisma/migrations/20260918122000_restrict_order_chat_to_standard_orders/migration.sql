-- Order chats belong exclusively to department standard orders. Remove legacy
-- messages that belonged to shortages or another no-longer-existing resource.
DELETE FROM "chat_order_messages" AS message
WHERE NOT EXISTS (
    SELECT 1
    FROM "orders_rel" AS "order"
    WHERE "order"."id"::TEXT = message."order_id"
      AND "order"."type" = 'standard'
);

ALTER TABLE "chat_order_messages"
    ALTER COLUMN "order_id" TYPE INTEGER USING "order_id"::INTEGER;

ALTER TABLE "chat_order_messages"
    ADD CONSTRAINT "chat_order_messages_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders_rel"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
