import type { z } from 'zod';
import type {
    chatHistoryQuerySchema,
    createOrderMessageSchema,
} from '../../schemas/chat.schema.js';

export type ChatHistoryQuery = z.infer<typeof chatHistoryQuerySchema>;

export type CreateOrderMessageRequest = z.infer<typeof createOrderMessageSchema>;
