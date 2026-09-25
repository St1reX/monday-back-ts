import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    idParamSchema,
    nullableDateSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const orderIdSchema = idParamSchema;

export const getOrdersQuerySchema = z.object({
    departmentId: positiveIntSchema.optional(),
    contractorId: positiveIntSchema.optional(),
    status: nonEmptyStringSchema.optional(),
    type: nonEmptyStringSchema.optional(),
    isArchived: queryBooleanSchema.transform((value) => value ?? false),
});

export const patchOrderMenuSchema = nonEmptyPatchSchema(z.object({
    dateTo: nullableDateSchema,
    notes: nullableTextSchema,
}));
