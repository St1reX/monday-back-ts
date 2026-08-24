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

const queryBooleanSchema = z.preprocess((value) => {
    if (value === undefined) return false;
    if (value === true || value === 'true' || value === '1' || value === 1) return true;
    if (value === false || value === 'false' || value === '0' || value === 0) return false;

    return value;
}, z.boolean());

export const orderIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getOrdersQuerySchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
    contractorId: z.coerce.number().int().positive().optional(),
    status: z.string().trim().min(1).optional(),
    type: z.string().trim().min(1).optional(),
    isArchived: queryBooleanSchema,
});

export const createOrderSchema = z.object({
    departmentId: z.coerce.number().int().positive(),
    contractorId: z.coerce.number().int().positive().nullable().optional(),
    status: z.string().trim().min(1),
    type: z.string().trim().min(1).optional(),
    name: nullableTextSchema,
    company: nullableTextSchema,
    dateFrom: nullableDateSchema,
    dateTo: nullableDateSchema,
    notes: nullableTextSchema,
});

export const patchOrderSchema = createOrderSchema.partial().refine(
    (input) => Object.keys(input).length > 0,
    { message: 'Brak danych do aktualizacji.' },
);
