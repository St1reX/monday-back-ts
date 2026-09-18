import type { z } from 'zod';
import type {
    getOrderItemStatusesQuerySchema,
    patchOrderItemLaserStatusSchema,
    patchOrderItemStatusSchema,
    patchOrderItemSchema,
} from '../../schemas/orderItems.schema.js';

export type GetOrderItemStatusesQuery = z.infer<typeof getOrderItemStatusesQuerySchema>;

export type PatchOrderItemRequest = z.infer<typeof patchOrderItemSchema>;

export type PatchOrderItemStatusRequest = z.infer<typeof patchOrderItemStatusSchema>;

export type PatchOrderItemLaserStatusRequest = z.infer<typeof patchOrderItemLaserStatusSchema>;
