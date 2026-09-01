import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    nullableTextSchema,
    positiveIntSchema,
    requestBooleanSchema,
} from '../../../shared/schemas/common.schema.js';
import { shortageSourceCodes } from '../constants/shortages.const.js';

export const shortageIdSchema = z.object({
    id: positiveIntSchema,
});

export const getShortagesQuerySchema = z.object({
    departmentId: positiveIntSchema.optional(),
    departmentSlug: nonEmptyStringSchema.optional(),
    status: nonEmptyStringSchema.optional(),
    isArchived: requestBooleanSchema.optional().default(false),
});

export const createShortageSchema = z.object({
    departmentId: positiveIntSchema.optional(),
    departmentSlug: nonEmptyStringSchema.optional(),
    productId: positiveIntSchema.optional(),
    sourceWarehouseOrderId: positiveIntSchema.optional(),
    sourceWarehouseOrderItemId: positiveIntSchema.optional(),
    skuCode: nonEmptyStringSchema.optional(),
    productName: nonEmptyStringSchema.optional(),
    dimension: nullableTextSchema,
    quantity: positiveIntSchema,
    reason: nullableTextSchema,
    imagePath: nullableTextSchema,
    source: z.enum([shortageSourceCodes.browserApp, shortageSourceCodes.mobileApp]).nullable(),
    laserId: positiveIntSchema.nullable().optional(),
    status: nonEmptyStringSchema,
    allowDuplicate: requestBooleanSchema.optional().default(false),
});

export const patchShortageSchema = nonEmptyPatchSchema(createShortageSchema.omit({
    allowDuplicate: true,
}));

export const patchShortageStatusSchema = z.object({
    status: nonEmptyStringSchema,
});

export const moveShortageDepartmentSchema = z.object({
    departmentId: positiveIntSchema.optional(),
    departmentSlug: nonEmptyStringSchema.optional(),
}).refine(
    (input) => Boolean(input.departmentId || input.departmentSlug),
    { message: 'Podaj dział docelowy.' },
);
