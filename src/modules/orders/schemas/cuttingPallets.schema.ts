import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nullableTextSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

export const cuttingPalletOrderParamsSchema = z.object({
    orderId: positiveIntSchema,
});

export const cuttingPalletParamsSchema = cuttingPalletOrderParamsSchema.extend({
    cuttingPalletId: positiveIntSchema,
});

export const cuttingPalletItemParamsSchema = cuttingPalletOrderParamsSchema.extend({
    itemId: positiveIntSchema,
});

export const createCuttingPalletSchema = z.object({
    name: nonEmptyStringSchema,
    person: nullableTextSchema.optional(),
});

export const assignCuttingPalletItemSchema = z.object({
    cuttingPalletId: positiveIntSchema.nullable(),
    expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
});
