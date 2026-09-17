import type { z } from 'zod';
import type {
    addWarehouseErrorItemToPalletSchema,
    collectWarehouseItemSchema,
    sendWarehouseErrorItemToDepartmentSchema,
} from '../../schemas/warehouseItems.schema.js';

export type CollectWarehouseItemRequest = z.infer<typeof collectWarehouseItemSchema>;
export type SendWarehouseErrorItemToDepartmentRequest = z.infer<typeof sendWarehouseErrorItemToDepartmentSchema>;
export type AddWarehouseErrorItemToPalletRequest = z.infer<typeof addWarehouseErrorItemToPalletSchema>;
