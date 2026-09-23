import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nullableNumberSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/);
const countryCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);
const nullableLatitudeSchema = nullableNumberSchema.refine(
    (value) => value === null || (value >= -90 && value <= 90),
    'Szerokość geograficzna musi mieścić się w zakresie od -90 do 90.',
);
const nullableLongitudeSchema = nullableNumberSchema.refine(
    (value) => value === null || (value >= -180 && value <= 180),
    'Długość geograficzna musi mieścić się w zakresie od -180 do 180.',
);

export const locationIdSchema = z.object({
    id: positiveIntSchema,
});

export const getLocationsQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addLocationSchema = z.object({
    slug: slugSchema,
    name: nonEmptyStringSchema,
    shortcut: nullableTextSchema.optional(),
    street: nullableTextSchema.optional(),
    buildingNumber: nullableTextSchema.optional(),
    city: nullableTextSchema.optional(),
    postalCode: nullableTextSchema.optional(),
    countryCode: countryCodeSchema.optional(),
    latitude: nullableLatitudeSchema.optional(),
    longitude: nullableLongitudeSchema.optional(),
    active: z.boolean().optional(),
});

export const patchLocationSchema = addLocationSchema.partial();
