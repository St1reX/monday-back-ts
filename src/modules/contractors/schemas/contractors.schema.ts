import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    nonNegativeIntSchema,
    idParamSchema,
    nullableTextSchema,
    queryBooleanSchema,
    requestBooleanSchema,
    countryCodeSchema,
} from '../../../shared/schemas/common.schema.js';
import { contractorCourierValues } from '../constants/contractorCouriers.const.js';

const optionalEmailSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const email = String(value).trim();

    return email || null;
}, z.email().nullable());

export const contractorIdSchema = idParamSchema;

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
    country: countryCodeSchema.optional(),
    preferredCourier: z.enum(contractorCourierValues).optional(),
    sortOrder: nonNegativeIntSchema.optional(),
    active: requestBooleanSchema.optional(),
});

export const patchContractorSchema = nonEmptyPatchSchema(addContractorSchema);
