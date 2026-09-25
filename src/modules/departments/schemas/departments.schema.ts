import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    idParamSchema,
    nullableTextSchema,
    queryBooleanSchema,
    slugSchema,
} from '../../../shared/schemas/common.schema.js';

export const departmentIdSchema = idParamSchema;

export const getDepartmentsQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addDepartmentSchema = z.object({
    slug: slugSchema,
    name: nonEmptyStringSchema,
    shortcut: nullableTextSchema.optional(),
    active: z.boolean().optional(),
});

export const patchDepartmentSchema = nonEmptyPatchSchema(addDepartmentSchema);
