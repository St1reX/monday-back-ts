import { z } from 'zod';

const optionalTextSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const text = String(value).trim();

    return text || null;
}, z.string().min(1).nullable());

const optionalNumberSchema = z.preprocess((value) => {
    if (value === null || value === undefined || value === '') return null;

    return value;
}, z.coerce.number().finite().nullable());

const optionalIntSchema = z.preprocess((value) => {
    if (value === null || value === undefined || value === '') return null;

    return value;
}, z.coerce.number().int().min(0).nullable());

export const productIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getProductsQuerySchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
    departmentSlug: z.string().trim().toLowerCase().min(1).optional(),
    search: z.string().trim().min(1).optional(),
});

export const addProductSchema = z.object({
    departmentId: z.coerce.number().int().positive(),
    skuCode: z.string().trim().min(1),
    model: z.string().trim().min(1),
    manualDimensions: optionalTextSchema.optional(),
    manufacturing: optionalTextSchema.optional(),
    heightCm: optionalNumberSchema.optional(),
    lengthCm: optionalNumberSchema.optional(),
    widthCm: optionalNumberSchema.optional(),
    warehousePosition: optionalTextSchema.optional(),
    moq: optionalIntSchema.optional(),
    minStock: optionalIntSchema.optional(),
    maxStock: optionalIntSchema.optional(),
    thumbnailPath: optionalTextSchema.optional(),
    imagePath: optionalTextSchema.optional(),
    weightKg: optionalNumberSchema.optional(),
    assignedToId: z.coerce.number().int().positive().nullable().optional(),
    isSs: z.boolean().optional(),
});

export const patchProductSchema = addProductSchema.partial();

export const setProductAssignmentSchema = z.object({
    assignedToId: z.coerce.number().int().positive().nullable(),
});

export const productFileIdSchema = z.object({
    fileId: z.coerce.number().int().positive(),
});
