import { z } from 'zod';
import {
    nonEmptyStringSchema,
    positiveIntSchema,
    requestBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const warehouseItemParamsSchema = z.object({
    id: positiveIntSchema,
    itemId: positiveIntSchema,
});

export const patchWarehouseItemStatusSchema = z.object({
    status: nonEmptyStringSchema,
    quantity: positiveIntSchema.optional(),
    errorReason: nonEmptyStringSchema.optional(),
});

export const sendWarehouseErrorItemToDepartmentSchema = z.object({
    createIfMissing: requestBooleanSchema.optional().default(false),
});

export const addWarehouseErrorItemToPalletSchema = z.object({
    palletId: positiveIntSchema,
});
