import { z } from 'zod';

function emptyToNull(value: unknown): unknown {
    return value === '' ? null : value;
}

const nullableTextSchema = z.preprocess(
    emptyToNull,
    z.string().trim().min(1).nullable().optional(),
);

const nullableDateSchema = z.preprocess(
    emptyToNull,
    z.coerce.date().nullable().optional(),
);

export const orderItemIdSchema = z.object({
    orderId: z.coerce.number().int().positive(),
    itemId: z.coerce.number().int().positive(),
});

export const orderItemsOrderIdSchema = z.object({
    orderId: z.coerce.number().int().positive(),
});

export const getOrderItemStatusesQuerySchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
});

export const createOrderItemSchema = z.object({
    productId: z.coerce.number().int().positive(),
    laserId: z.coerce.number().int().positive().nullable().optional(),
    status: z.string().trim().min(1),
    laserStatus: z.string().trim().min(1),
    quantity: z.coerce.number().int().positive(),
    notes: nullableTextSchema,
    sortOrder: z.coerce.number().int().nullable().optional(),
    cutAt: nullableDateSchema,
    finishedAt: nullableDateSchema,
});

export const patchOrderItemSchema = createOrderItemSchema.partial().refine(
    (input) => Object.keys(input).length > 0,
    { message: 'Brak danych do aktualizacji.' },
);

export const patchOrderItemStatusSchema = z.object({
    status: z.string().trim().min(1),
});

export const patchOrderItemLaserStatusSchema = z.object({
    laserStatus: z.string().trim().min(1),
});
