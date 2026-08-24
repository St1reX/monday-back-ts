import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const departmentIdSchema = z.object({
    id: positiveIntSchema,
});

export const getDepartmentsQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addDepartmentSchema = z.object({
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/),
    name: nonEmptyStringSchema,
    shortcut: nullableTextSchema.optional(),
    active: z.boolean().optional(),
});

export const patchDepartmentSchema = addDepartmentSchema.partial();
