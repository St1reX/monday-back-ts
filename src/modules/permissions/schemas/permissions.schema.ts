import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonNegativeIntSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const permissionModuleIdSchema = z.object({
    id: positiveIntSchema,
});

export const getPermissionModulesQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addPermissionModuleSchema = z.object({
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/),
    name: nonEmptyStringSchema,
    description: nullableTextSchema.optional(),
    sortOrder: nonNegativeIntSchema.optional(),
    active: z.boolean().optional(),
});

export const patchPermissionModuleSchema = addPermissionModuleSchema.partial();
