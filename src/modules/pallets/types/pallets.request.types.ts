import type { z } from 'zod';
import type {
    addWarehousePalletItemSchema,
    assignOrderItemPalletSchema,
    createPalletSchema,
    finalizeWarehouseNoPalletsTransportSchema,
    finalizeWarehousePalletsTransportSchema,
    patchPalletSchema,
    patchPalletStatusSchema,
} from '../schemas/pallets.schema.js';

export type CreatePalletRequest = z.infer<typeof createPalletSchema>;
export type PatchPalletRequest = z.infer<typeof patchPalletSchema>;
export type PatchPalletStatusRequest = z.infer<typeof patchPalletStatusSchema>;
export type AssignOrderItemPalletRequest = z.infer<typeof assignOrderItemPalletSchema>;
export type AddWarehousePalletItemRequest = z.infer<typeof addWarehousePalletItemSchema>;
export type FinalizeWarehousePalletsTransportRequest = z.infer<typeof finalizeWarehousePalletsTransportSchema>;
export type FinalizeWarehouseNoPalletsTransportRequest = z.infer<typeof finalizeWarehouseNoPalletsTransportSchema>;
