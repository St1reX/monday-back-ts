import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    nullableDateSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const orderIdSchema = z.object({
    id: positiveIntSchema,
});

export const getOrdersQuerySchema = z.object({
    departmentId: positiveIntSchema.optional(),
    contractorId: positiveIntSchema.optional(),
    status: nonEmptyStringSchema.optional(),
    type: nonEmptyStringSchema.optional(),
    isArchived: queryBooleanSchema.transform((value) => value ?? false),
});

export const createOrderSchema = z.object({
    departmentId: positiveIntSchema,
    contractorId: positiveIntSchema.nullable().optional(),
    status: nonEmptyStringSchema,
    type: nonEmptyStringSchema.optional(),
    name: nullableTextSchema,
    company: nullableTextSchema,
    dateFrom: nullableDateSchema,
    dateTo: nullableDateSchema,
    notes: nullableTextSchema,
});

export const patchOrderSchema = nonEmptyPatchSchema(createOrderSchema);

export const patchOrderMenuSchema = nonEmptyPatchSchema(z.object({
    dateTo: nullableDateSchema,
    notes: nullableTextSchema,
}));
