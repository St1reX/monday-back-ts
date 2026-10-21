import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    idParamSchema,
    nonNegativeIntSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
    passwordSchema,
    slugSchema,
} from '../../../shared/schemas/common.schema.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';

export const permissionModuleIdSchema = idParamSchema;

export const getPermissionModulesQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addPermissionModuleSchema = z.object({
    slug: slugSchema,
    name: nonEmptyStringSchema,
    description: nullableTextSchema.optional(),
    sortOrder: nonNegativeIntSchema.optional(),
    active: z.boolean().optional(),
});

export const patchPermissionModuleSchema = nonEmptyPatchSchema(addPermissionModuleSchema);

const accessLevelSchema = z.enum([accessLevels.read, accessLevels.write, accessLevels.manage]);

const departmentAccessSchema = z.object({
    departmentId: positiveIntSchema,
});

const roleModuleAccessSchema = z.object({
    moduleId: positiveIntSchema,
    accessLevel: accessLevelSchema,
});

export const permissionRoleIdSchema = idParamSchema;

export const addPermissionRoleSchema = z.object({
    slug: slugSchema,
    name: nonEmptyStringSchema,
    description: nullableTextSchema.optional(),
    moduleAccesses: z.array(roleModuleAccessSchema),
});

export const patchPermissionRoleSchema = nonEmptyPatchSchema(z.object({
    slug: slugSchema.optional(),
    name: nonEmptyStringSchema.optional(),
    description: nullableTextSchema.optional(),
    moduleAccesses: z.array(roleModuleAccessSchema).optional(),
}));

const userAccessSchema = z.object({
    departmentAccesses: z.array(departmentAccessSchema),
    roleId: positiveIntSchema,
});

export const permissionUserIdSchema = idParamSchema;

export const addPermissionUserSchema = userAccessSchema.extend({
    username: nonEmptyStringSchema,
    password: passwordSchema,
});

export const patchPermissionUserSchema = userAccessSchema.extend({
    username: nonEmptyStringSchema.optional(),
});

export const patchPermissionUserPasswordSchema = z.object({
    password: passwordSchema,
});
