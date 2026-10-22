import { z } from 'zod';
import {
    nonEmptyStringSchema,
    idParamSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const statusIdSchema = idParamSchema;

export const getStatusesQuerySchema = z.object({
    scope: nonEmptyStringSchema.optional(),
    departmentId: positiveIntSchema.nullable().optional(),
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const patchStatusColorSchema = z.object({
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
});
