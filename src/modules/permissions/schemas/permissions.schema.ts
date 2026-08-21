import { z } from 'zod';

const optionalTextSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const text = String(value).trim();

    return text || null;
}, z.string().min(1).nullable());

const queryBooleanSchema = z.preprocess((value) => {
    if (value === undefined || value === '') return undefined;
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;

    return value;
}, z.boolean().optional());

export const permissionModuleIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getPermissionModulesQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addPermissionModuleSchema = z.object({
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/),
    name: z.string().trim().min(1),
    description: optionalTextSchema.optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
    active: z.boolean().optional(),
});

export const patchPermissionModuleSchema = addPermissionModuleSchema.partial();
