import { z } from 'zod';

export const warehouseItemParamsSchema = z.object({
    id: z.coerce.number().int().positive(),
    itemId: z.coerce.number().int().positive(),
});

export const patchWarehouseItemStatusSchema = z.object({
    status: z.string().trim().min(1),
    quantity: z.coerce.number().int().positive().optional(),
    errorReason: z.string().trim().min(1).optional(),
});

export const sendWarehouseErrorItemToDepartmentSchema = z.object({
    createIfMissing: z.coerce.boolean().optional().default(false),
});

export const addWarehouseErrorItemToPalletSchema = z.object({
    palletId: z.coerce.number().int().positive(),
});
