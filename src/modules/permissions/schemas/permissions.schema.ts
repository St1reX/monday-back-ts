import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonNegativeIntSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';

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

const accessLevelSchema = z.enum([accessLevels.read, accessLevels.write, accessLevels.manage]);

const departmentAccessSchema = z.object({
    departmentId: positiveIntSchema,
    accessLevel: accessLevelSchema,
});

const moduleAccessSchema = z.object({
    moduleId: positiveIntSchema,
    accessLevel: accessLevelSchema,
});

const userAccessSchema = z.object({
    departmentAccesses: z.array(departmentAccessSchema),
    moduleAccesses: z.array(moduleAccessSchema),
});

export const permissionUserIdSchema = z.object({
    id: positiveIntSchema,
});

export const addPermissionUserSchema = userAccessSchema.extend({
    username: nonEmptyStringSchema,
    password: z.string().min(4),
});

export const patchPermissionUserSchema = userAccessSchema.extend({
    username: nonEmptyStringSchema.optional(),
}).refine((input) => Object.keys(input).length > 0, 'Nie podano danych do aktualizacji użytkownika.');

export const patchPermissionUserPasswordSchema = z.object({
    password: z.string().min(4),
});
