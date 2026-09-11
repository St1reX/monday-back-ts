import { z } from 'zod';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';
import { chatOrderTypes } from '../constants/chat.const.js';

export const privateChatParamsSchema = z.object({
    partnerId: positiveIntSchema,
});

export const chatGroupParamsSchema = z.object({
    id: nonEmptyStringSchema,
});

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

export const chatOrdersQuerySchema = z.object({
    department: nonEmptyStringSchema,
    type: z.enum([chatOrderTypes.orders, chatOrderTypes.shortages]),
});

export const createPrivateMessageSchema = z.object({
    text: nonEmptyStringSchema,
});

export const createChatGroupSchema = z.object({
    name: nonEmptyStringSchema,
    memberIds: z.array(positiveIntSchema).min(3),
});

export const patchChatGroupSchema = z.object({
    name: nonEmptyStringSchema,
    memberIds: z.array(positiveIntSchema).min(3),
});

export const createGroupMessageSchema = z.object({
    text: nonEmptyStringSchema,
});

export const createOrderMessageSchema = z.object({
    text: nonEmptyStringSchema,
});
