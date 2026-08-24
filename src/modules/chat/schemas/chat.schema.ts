import { z } from 'zod';

export const privateChatParamsSchema = z.object({
    partnerId: z.coerce.number().int().positive(),
});

export const chatGroupParamsSchema = z.object({
    id: z.string().trim().min(1),
});

export const orderChatParamsSchema = z.object({
    orderId: z.string().trim().min(1),
});

export const orderChatMessageParamsSchema = z.object({
    orderId: z.string().trim().min(1),
    messageId: z.coerce.number().int().positive(),
});

export const chatHistoryQuerySchema = z.object({
    limit: z.coerce.number().int().positive().max(500).optional().default(100),
});

export const chatOrdersQuerySchema = z.object({
    department: z.string().trim().min(1),
    type: z.enum(['hurt', 'braki']),
});

export const createPrivateMessageSchema = z.object({
    text: z.string().trim().min(1),
});

export const createChatGroupSchema = z.object({
    name: z.string().trim().min(1),
    memberIds: z.array(z.coerce.number().int().positive()).min(2),
});

export const patchChatGroupSchema = z.object({
    name: z.string().trim().min(1),
    memberIds: z.array(z.coerce.number().int().positive()).min(2),
});

export const createGroupMessageSchema = z.object({
    text: z.string().trim().min(1),
});

export const createOrderMessageSchema = z.object({
    text: z.string().trim().min(1),
});
