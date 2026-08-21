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

export const statusIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getStatusesQuerySchema = z.object({
    scope: z.string().trim().min(1).optional(),
    departmentId: z.coerce.number().int().positive().nullable().optional(),
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addStatusSchema = z.object({
    scope: z.string().trim().min(1),
    code: z.string().trim().min(1),
    label: z.string().trim().min(1),
    color: optionalTextSchema.optional(),
    icon: optionalTextSchema.optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
    isDefault: z.boolean().optional(),
    isTerminal: z.boolean().optional(),
    active: z.boolean().optional(),
    departmentId: z.coerce.number().int().positive().nullable().optional(),
});

export const patchStatusSchema = addStatusSchema.partial();
