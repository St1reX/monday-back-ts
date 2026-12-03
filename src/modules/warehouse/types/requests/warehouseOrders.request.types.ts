import type { z } from 'zod';
import type {
    createWarehouseOrderSchema,
    mergeWarehouseOrdersSchema,
    addWarehouseOrderItemSchema,
    finishWarehouseCollectionSchema,
    getWarehouseOrdersQuerySchema,
    markWarehouseOrderReadyForTransportSchema,
    startWarehouseCollectionSchema,
    warehouseOrderImportSchema,
} from '../../schemas/warehouseOrders.schema.js';

export type GetWarehouseOrdersQuery = z.infer<typeof getWarehouseOrdersQuerySchema>;

export type CreateWarehouseOrderRequest = z.infer<typeof createWarehouseOrderSchema>;
export type MergeWarehouseOrdersRequest = z.infer<typeof mergeWarehouseOrdersSchema>;
export type AddWarehouseOrderItemRequest = z.infer<typeof addWarehouseOrderItemSchema>;

export type StartWarehouseCollectionRequest = z.infer<typeof startWarehouseCollectionSchema>;
export type FinishWarehouseCollectionRequest = z.infer<typeof finishWarehouseCollectionSchema>;
export type MarkWarehouseOrderReadyForTransportRequest = z.infer<typeof markWarehouseOrderReadyForTransportSchema>;

export type WarehouseOrderImportRequest = z.infer<typeof warehouseOrderImportSchema>;
