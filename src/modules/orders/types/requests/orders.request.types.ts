import type { z } from 'zod';
import type {
    createOrderSchema,
    getOrdersQuerySchema,
    patchOrderMenuSchema,
    patchOrderSchema,
} from '../../schemas/orders.schema.js';

export type GetOrdersQuery = z.infer<typeof getOrdersQuerySchema>;

export type CreateOrderRequest = z.infer<typeof createOrderSchema>;

export type PatchOrderRequest = z.infer<typeof patchOrderSchema>;

export type PatchOrderMenuRequest = z.infer<typeof patchOrderMenuSchema>;
