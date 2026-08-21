import { z } from 'zod';
import { orderContractorCouriers } from '../../../shared/constants/orderContractors.js';

const optionalTextSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const text = String(value).trim();

    return text || null;
}, z.string().min(1).nullable());

const queryBooleanSchema = z.preprocess((value) => {
    if (value === undefined || value === '') return undefined;
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;

    return value;
}, z.boolean().optional());

const optionalEmailSchema = z.preprocess((value) => {
    if (value === null || value === undefined) return null;

    const email = String(value).trim();

    return email || null;
}, z.email().nullable());

export const contractorIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getContractorsQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addContractorSchema = z.object({
    name: z.string().trim().min(1),
    photo: optionalTextSchema.optional(),
    email: optionalEmailSchema.optional(),
    phone: optionalTextSchema.optional(),
    street: optionalTextSchema.optional(),
    buildingNumber: optionalTextSchema.optional(),
    city: optionalTextSchema.optional(),
    postalCode: optionalTextSchema.optional(),
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
    preferredCourier: z.enum(orderContractorCouriers).optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
    active: z.boolean().optional(),
});

export const patchContractorSchema = addContractorSchema.partial();
