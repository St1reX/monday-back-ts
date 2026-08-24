import { z } from 'zod';
import { nonEmptyStringSchema, nonNegativeIntSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export const laserIdSchema = z.object({
    id: positiveIntSchema,
});

export const addLaserSchema = z.object({
    name: nonEmptyStringSchema,
    description: nonEmptyStringSchema.nullable().optional(),
    active: z.boolean().optional(),
    sortOrder: nonNegativeIntSchema.optional(),
});

export const patchLaserSchema = addLaserSchema.partial();
