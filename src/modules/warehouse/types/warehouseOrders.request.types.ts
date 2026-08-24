import type { z } from 'zod';
import type {
    createWarehouseOrderSchema,
    getWarehouseOrdersQuerySchema,
    patchWarehouseOrderStatusSchema,
} from '../schemas/warehouseOrders.schema.js';

export type GetWarehouseOrdersQuery = z.infer<typeof getWarehouseOrdersQuerySchema>;

export type CreateWarehouseOrderRequest = z.infer<typeof createWarehouseOrderSchema>;

export type PatchWarehouseOrderStatusRequest = z.infer<typeof patchWarehouseOrderStatusSchema>;
