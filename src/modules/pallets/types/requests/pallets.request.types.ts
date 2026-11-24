import type { z } from 'zod';
import type {
    addWarehousePalletItemSchema,
    assignOrderPalletItemsSchema,
    assignOrderItemPalletSchema,
    createOrderPalletSchema,
    createPalletSchema,
    finalizeWarehouseNoPalletsTransportSchema,
    finalizeWarehousePalletsTransportSchema,
    importOrderPalletSchema,
    patchPalletSchema,
    patchWarehousePalletSchema,
    patchPalletStatusSchema,
} from '../../schemas/pallets.schema.js';

export type CreatePalletRequest = z.infer<typeof createPalletSchema>;
export type CreateOrderPalletRequest = z.infer<typeof createOrderPalletSchema>;
export type PatchPalletRequest = z.infer<typeof patchPalletSchema>;
export type PatchWarehousePalletRequest = z.infer<typeof patchWarehousePalletSchema>;
export type PatchPalletStatusRequest = z.infer<typeof patchPalletStatusSchema>;
export type AssignOrderItemPalletRequest = z.infer<typeof assignOrderItemPalletSchema>;
export type AssignOrderPalletItemsRequest = z.infer<typeof assignOrderPalletItemsSchema>;
export type ImportOrderPalletRequest = z.infer<typeof importOrderPalletSchema>;
export type AddWarehousePalletItemRequest = z.infer<typeof addWarehousePalletItemSchema>;
export type FinalizeWarehousePalletsTransportRequest = z.infer<typeof finalizeWarehousePalletsTransportSchema>;
export type FinalizeWarehouseNoPalletsTransportRequest = z.infer<typeof finalizeWarehouseNoPalletsTransportSchema>;
