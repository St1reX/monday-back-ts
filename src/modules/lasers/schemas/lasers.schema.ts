import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    nonNegativeIntSchema,
    idParamSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

export const laserIdSchema = idParamSchema;

export const laserHistoryQuerySchema = z.object({
    days: z.coerce.number().int().min(1).max(31).default(1),
});

export const addLaserSchema = z.object({
    name: nonEmptyStringSchema,
    productionSiteId: positiveIntSchema.nullable().optional(),
    description: nonEmptyStringSchema.nullable().optional(),
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
    active: z.boolean().optional(),
    sortOrder: nonNegativeIntSchema.optional(),
});

export const patchLaserSchema = nonEmptyPatchSchema(addLaserSchema);
