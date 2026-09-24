import { z } from 'zod';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

const shippingLabelRecipientSchema = z.object({
    name: nonEmptyStringSchema,
    countryCode: nonEmptyStringSchema,
    postalCode: nonEmptyStringSchema,
    city: nonEmptyStringSchema,
    street: nonEmptyStringSchema,
    buildingNumber: nonEmptyStringSchema,
    phone: nonEmptyStringSchema,
    email: z.string().trim().email().optional(),
});

export const createShippingLabelSchema = z.object({
    printClientId: positiveIntSchema,
    reference: nonEmptyStringSchema,
    weightKg: z.coerce.number().positive(),
    recipient: shippingLabelRecipientSchema,
});
