import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    nonNegativeIntSchema,
    idParamSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const statusIdSchema = idParamSchema;

export const getStatusesQuerySchema = z.object({
    scope: nonEmptyStringSchema.optional(),
    departmentId: positiveIntSchema.nullable().optional(),
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addStatusSchema = z.object({
    scope: nonEmptyStringSchema,
    code: nonEmptyStringSchema,
    label: nonEmptyStringSchema,
    color: nullableTextSchema.optional(),
    icon: nullableTextSchema.optional(),
    sortOrder: nonNegativeIntSchema.optional(),
    isDefault: z.boolean().optional(),
    isTerminal: z.boolean().optional(),
    active: z.boolean().optional(),
    departmentId: positiveIntSchema.nullable().optional(),
});

export const patchStatusSchema = nonEmptyPatchSchema(addStatusSchema);
