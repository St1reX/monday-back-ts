import { z } from 'zod';
import { orderContractorCouriers } from '../../../shared/constants/orderContractors.js';
import {
    nonEmptyStringSchema,
    nonNegativeIntSchema,
    nullableTextSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

const optionalEmailSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const email = String(value).trim();

    return email || null;
}, z.email().nullable());

export const contractorIdSchema = z.object({
    id: positiveIntSchema,
});

export const getContractorsQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addContractorSchema = z.object({
    name: nonEmptyStringSchema,
    photo: nullableTextSchema.optional(),
    email: optionalEmailSchema.optional(),
    phone: nullableTextSchema.optional(),
    street: nullableTextSchema.optional(),
    buildingNumber: nullableTextSchema.optional(),
    city: nullableTextSchema.optional(),
    postalCode: nullableTextSchema.optional(),
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
    preferredCourier: z.enum(orderContractorCouriers).optional(),
    sortOrder: nonNegativeIntSchema.optional(),
    active: z.boolean().optional(),
});

export const patchContractorSchema = addContractorSchema.partial();
