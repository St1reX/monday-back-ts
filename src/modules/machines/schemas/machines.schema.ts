import { z } from 'zod';
import { MachineType } from '@prisma/client';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    nonNegativeIntSchema,
    idParamSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

export const machineIdSchema = idParamSchema;

export const getMachinesQuerySchema = z.object({
    type: z.enum(MachineType).optional(),
    active: z.enum(['true', 'false']).optional().transform((value) => value === undefined ? undefined : value === 'true'),
});

export const addMachineSchema = z.object({
    type: z.enum(MachineType),
    name: nonEmptyStringSchema,
    productionSiteId: positiveIntSchema.nullable().optional(),
    description: nonEmptyStringSchema.nullable().optional(),
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
    active: z.boolean().optional(),
    sortOrder: nonNegativeIntSchema.optional(),
});

export const patchMachineSchema = nonEmptyPatchSchema(addMachineSchema);

export const laserHistoryQuerySchema = z.object({
    days: z.coerce.number().int().min(1).max(31).default(1),
});
