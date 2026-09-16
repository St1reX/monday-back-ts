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

export const collectWarehouseItemSchema = z.object({
    quantity: positiveIntSchema.optional(),
});

export const reportWarehouseItemProblemSchema = z.object({
    errorReason: nonEmptyStringSchema,
});

export const sendWarehouseErrorItemToDepartmentSchema = z.object({
    createIfMissing: requestBooleanSchema.optional().default(false),
});

export const addWarehouseErrorItemToPalletSchema = z.object({
    palletId: positiveIntSchema,
});
