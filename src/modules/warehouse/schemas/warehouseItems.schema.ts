import { z } from 'zod';
import {
    positiveIntSchema,
    requestBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const warehouseItemParamsSchema = z.object({
    id: positiveIntSchema,
    itemId: positiveIntSchema,
});

export const collectWarehouseItemSchema = z.object({
    quantity: positiveIntSchema.optional(),
    palletId: positiveIntSchema.optional(),
    packageId: positiveIntSchema.optional(),
});

export const sendWarehouseErrorItemToDepartmentSchema = z.object({
    createIfMissing: requestBooleanSchema.optional().default(false),
});

export const addWarehouseErrorItemToPalletSchema = z.object({
    palletId: positiveIntSchema,
});
