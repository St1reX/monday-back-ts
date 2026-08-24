import { z } from 'zod';

function emptyToNull(value: unknown): unknown {
    return value === '' ? null : value;
}

const nullableTextSchema = z.preprocess(
    emptyToNull,
    z.string().trim().min(1).nullable().optional(),
);

const requestBooleanSchema = z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;

    return value;
}, z.boolean());

export const shortageIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getShortagesQuerySchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
    departmentSlug: z.string().trim().min(1).optional(),
    status: z.string().trim().min(1).optional(),
    isArchived: requestBooleanSchema.optional().default(false),
});

export const createShortageSchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
    departmentSlug: z.string().trim().min(1).optional(),
    productId: z.coerce.number().int().positive().optional(),
    sourceWarehouseOrderId: z.coerce.number().int().positive().optional(),
    sourceWarehouseOrderItemId: z.coerce.number().int().positive().optional(),
    skuCode: z.string().trim().min(1).optional(),
    productName: z.string().trim().min(1).optional(),
    dimension: nullableTextSchema,
    quantity: z.coerce.number().int().positive(),
    reason: nullableTextSchema,
    imagePath: nullableTextSchema,
    source: nullableTextSchema,
    orderId: nullableTextSchema,
    laserId: z.coerce.number().int().positive().nullable().optional(),
    status: z.string().trim().min(1),
    allowDuplicate: requestBooleanSchema.optional().default(false),
});

export const patchShortageSchema = createShortageSchema.omit({
    allowDuplicate: true,
}).partial().refine(
    (input) => Object.keys(input).length > 0,
    { message: 'Brak danych do aktualizacji.' },
);

export const patchShortageStatusSchema = z.object({
    status: z.string().trim().min(1),
});

export const moveShortageDepartmentSchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
    departmentSlug: z.string().trim().min(1).optional(),
}).refine(
    (input) => Boolean(input.departmentId || input.departmentSlug),
    { message: 'Podaj dział docelowy.' },
);
