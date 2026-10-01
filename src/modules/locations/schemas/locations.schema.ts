import { z } from 'zod';
import {
    nonEmptyStringSchema,
    countryCodeSchema,
    idParamSchema,
    nullableNumberSchema,
    nullableTextSchema,
    slugSchema,
} from '../../../shared/schemas/common.schema.js';

const nullableLatitudeSchema = nullableNumberSchema.refine(
    (value) => value === null || (value >= -90 && value <= 90),
    'Szerokość geograficzna musi mieścić się w zakresie od -90 do 90.',
);
const nullableLongitudeSchema = nullableNumberSchema.refine(
    (value) => value === null || (value >= -180 && value <= 180),
    'Długość geograficzna musi mieścić się w zakresie od -180 do 180.',
);

export const locationIdSchema = idParamSchema;

const locationFieldsSchema = z.object({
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
});

export const addLocationSchema = locationFieldsSchema.superRefine((input, context) => {
    const hasLatitude = input.latitude !== null && input.latitude !== undefined;
    const hasLongitude = input.longitude !== null && input.longitude !== undefined;
    const hasCompleteAddress = Boolean(
        input.street && input.buildingNumber && input.city && input.postalCode,
    );

    if (hasLatitude !== hasLongitude) {
        context.addIssue({
            code: 'custom',
            path: [hasLatitude ? 'longitude' : 'latitude'],
            message: 'Szerokość i długość geograficzna muszą być podane razem.',
        });
    }

    if ((hasLatitude && hasLongitude) || hasCompleteAddress) return;

    context.addIssue({
        code: 'custom',
        path: ['street'],
        message: 'Podaj kompletne dane adresowe albo obie współrzędne geograficzne.',
    });
});

export const patchLocationSchema = locationFieldsSchema.partial().superRefine((input, context) => {
    if (Object.keys(input).length === 0) {
        context.addIssue({
            code: 'custom',
            message: 'Brak danych do aktualizacji.',
        });
    }

    const isAddressUpdated = [
        input.street,
        input.buildingNumber,
        input.city,
        input.postalCode,
        input.countryCode,
    ].some((value) => value !== undefined);
    const hasCompleteAddress = Boolean(
        input.street && input.buildingNumber && input.city && input.postalCode,
    );
    const hasLatitude = input.latitude !== undefined;
    const hasLongitude = input.longitude !== undefined;

    if (hasLatitude !== hasLongitude) {
        context.addIssue({
            code: 'custom',
            path: [hasLatitude ? 'longitude' : 'latitude'],
            message: 'Szerokość i długość geograficzna muszą być podane razem.',
        });
    }

    if (isAddressUpdated && !hasCompleteAddress) {
        context.addIssue({
            code: 'custom',
            path: ['street'],
            message: 'Przy zmianie adresu podaj ulicę, numer, kod pocztowy i miasto.',
        });
    }
});
