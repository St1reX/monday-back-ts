import type { z } from 'zod';
import type { getOrdersQuerySchema, patchOrderMenuSchema } from '../../schemas/orders.schema.js';

export type GetOrdersQuery = z.infer<typeof getOrdersQuerySchema>;

export type PatchOrderMenuRequest = z.infer<typeof patchOrderMenuSchema>;
