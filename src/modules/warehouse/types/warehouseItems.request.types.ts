import type { z } from 'zod';
import type {
    addWarehouseErrorItemToPalletSchema,
    patchWarehouseItemStatusSchema,
    sendWarehouseErrorItemToDepartmentSchema,
} from '../schemas/warehouseItems.schema.js';

export type PatchWarehouseItemStatusRequest = z.infer<typeof patchWarehouseItemStatusSchema>;
export type SendWarehouseErrorItemToDepartmentRequest = z.infer<typeof sendWarehouseErrorItemToDepartmentSchema>;
export type AddWarehouseErrorItemToPalletRequest = z.infer<typeof addWarehouseErrorItemToPalletSchema>;
