import type { z } from 'zod';
import type {
    createWarehouseOrderSchema,
    getWarehouseOrdersQuerySchema,
    patchWarehouseOrderStatusSchema,
    warehouseOrderImportSchema,
} from '../schemas/warehouseOrders.schema.js';

export type GetWarehouseOrdersQuery = z.infer<typeof getWarehouseOrdersQuerySchema>;

export type CreateWarehouseOrderRequest = z.infer<typeof createWarehouseOrderSchema>;

export type PatchWarehouseOrderStatusRequest = z.infer<typeof patchWarehouseOrderStatusSchema>;

export type WarehouseOrderImportRequest = z.infer<typeof warehouseOrderImportSchema>;
