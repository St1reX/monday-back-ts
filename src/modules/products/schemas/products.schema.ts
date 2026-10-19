import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    idParamSchema,
    nullableNonNegativeIntSchema,
    nullableNumberSchema,
    nullableTextSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

const productContainersSchema = z.preprocess((value) => {
    if (typeof value !== 'string') return value;

    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}, z.array(z.object({
    containerId: positiveIntSchema,
    quantity: positiveIntSchema,
})).superRefine((containers, context) => {
    const ids = new Set<number>();

    containers.forEach((container, index) => {
        if (ids.has(container.containerId)) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Jednostka może być przypisana do produktu tylko raz.',
                path: [index, 'containerId'],
            });
        }

        ids.add(container.containerId);
    });
}));

export const productIdSchema = idParamSchema;

export const getProductsQuerySchema = z.object({
    departmentId: positiveIntSchema.optional(),
    departmentSlug: z.string().trim().toLowerCase().min(1).optional(),
    search: nonEmptyStringSchema.optional(),
    page: positiveIntSchema.optional(),
    pageSize: z.coerce.number().int().refine((value) => [20, 30, 40].includes(value)).optional(),
});

export const addProductSchema = z.object({
    departmentId: positiveIntSchema,
    skuCode: nonEmptyStringSchema,
    model: nonEmptyStringSchema,
    manualDimensions: nullableTextSchema.optional(),
    manufacturing: nullableTextSchema.optional(),
    heightCm: nullableNumberSchema.optional(),
    lengthCm: nullableNumberSchema.optional(),
    widthCm: nullableNumberSchema.optional(),
    warehousePosition: nullableTextSchema.optional(),
    moq: nullableNonNegativeIntSchema.optional(),
    currentStock: nullableNonNegativeIntSchema.optional(),
    minStock: nullableNonNegativeIntSchema.optional(),
    maxStock: nullableNonNegativeIntSchema.optional(),
    thumbnailPath: nullableTextSchema.optional(),
    imagePath: nullableTextSchema.optional(),
    weightKg: nullableNumberSchema.optional(),
    assignedToId: positiveIntSchema.nullable().optional(),
    containers: productContainersSchema.optional(),
});

export const patchProductSchema = nonEmptyPatchSchema(addProductSchema);

export const setProductAssignmentSchema = z.object({
    assignedToId: positiveIntSchema.nullable(),
});

export const productFileIdSchema = z.object({
    fileId: positiveIntSchema,
});

export const containerIdSchema = z.object({
    containerId: positiveIntSchema,
});

export const createContainerSchema = z.object({
    name: nonEmptyStringSchema,
});

export const patchContainerSchema = createContainerSchema;
