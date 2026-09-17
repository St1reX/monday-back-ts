import type { z } from 'zod';
import type {
    chatHistoryQuerySchema,
    chatOrdersQuerySchema,
    createChatGroupSchema,
    createGroupMessageSchema,
    createOrderMessageSchema,
    createPrivateMessageSchema,
    patchChatGroupSchema,
} from '../../schemas/chat.schema.js';

export type ChatHistoryQuery = z.infer<typeof chatHistoryQuerySchema>;

export type ChatOrdersQuery = z.infer<typeof chatOrdersQuerySchema>;

export type CreatePrivateMessageRequest = z.infer<typeof createPrivateMessageSchema>;

export type CreateChatGroupRequest = z.infer<typeof createChatGroupSchema>;

export type PatchChatGroupRequest = z.infer<typeof patchChatGroupSchema>;

export type CreateGroupMessageRequest = z.infer<typeof createGroupMessageSchema>;

export type CreateOrderMessageRequest = z.infer<typeof createOrderMessageSchema>;
