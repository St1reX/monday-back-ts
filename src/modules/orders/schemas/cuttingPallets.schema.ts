import { z } from 'zod';
import { expectedUpdatedAtSchema, nullableTextSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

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
    person: nullableTextSchema.optional(),
}).strict();

export const assignCuttingPalletItemSchema = z.object({
    cuttingPalletId: positiveIntSchema.nullable(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
});
