import { z } from 'zod';

export const nonEmptyStringSchema = z.string().trim().min(1);

export const positiveIntSchema = z.coerce.number().int().positive();

export const idParamSchema = z.object({
    id: positiveIntSchema,
});

export const nonNegativeIntSchema = z.coerce.number().int().min(0);

export const nonNegativeNumberSchema = z.coerce.number().nonnegative();

export const nullableTextSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const text = String(value).trim();

    return text || null;
}, z.string().min(1).nullable());

export const nullableNumberSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().finite().nullable(),
);

export const nullablePositiveNumberSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().positive().nullable(),
);

export const nullableIntSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().int().nullable(),
);

export const nullableNonNegativeIntSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().int().min(0).nullable(),
);

export const nullableDateSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.date().nullable(),
);

export const queryBooleanSchema = z.preprocess((value) => {
    if (value === undefined || value === '') return undefined;
    if (value === 'true' || value === true || value === '1' || value === 1) return true;
    if (value === 'false' || value === false || value === '0' || value === 0) return false;

    return value;
}, z.boolean().optional());

export const requestBooleanSchema = z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;

    return value;
}, z.boolean());

export const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/);

export const countryCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);

export const expectedUpdatedAtSchema = z.string().datetime({ offset: true }).optional();

export const passwordSchema = z.string().min(4, 'Password must have at least 4 characters');

export function nonEmptyPatchSchema<TShape extends z.ZodRawShape>(
    schema: z.ZodObject<TShape>,
    message = 'Brak danych do aktualizacji.',
) {
    return schema.partial().refine(
        (input) => Object.keys(input).length > 0,
        { message },
    );
}
