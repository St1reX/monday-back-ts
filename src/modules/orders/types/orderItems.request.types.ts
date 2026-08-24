import type { z } from 'zod';
import type {
    createOrderItemSchema,
    getOrderItemStatusesQuerySchema,
    patchOrderItemSchema,
} from '../schemas/orderItems.schema.js';

export type GetOrderItemStatusesQuery = z.infer<typeof getOrderItemStatusesQuerySchema>;

export type CreateOrderItemRequest = z.infer<typeof createOrderItemSchema>;

export type PatchOrderItemRequest = z.infer<typeof patchOrderItemSchema>;
