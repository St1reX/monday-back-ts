import { z } from 'zod';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export const orderChatParamsSchema = z.object({
    orderId: nonEmptyStringSchema,
});

export const orderChatMessageParamsSchema = z.object({
    orderId: nonEmptyStringSchema,
    messageId: positiveIntSchema,
});

export const chatHistoryQuerySchema = z.object({
    limit: positiveIntSchema.max(500).optional().default(100),
});

export const createOrderMessageSchema = z.object({
    text: nonEmptyStringSchema,
});
