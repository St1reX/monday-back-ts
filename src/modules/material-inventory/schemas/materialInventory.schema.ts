import { z } from 'zod';
import { SheetRollMachine } from '@prisma/client';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

const requiredNumberSchema = z.preprocess((value) => {
    if (value === null || value === undefined || value === '') return undefined;

    const parsed = Number(String(value).replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : undefined;
}, z.number().positive());

const optionalNumberSchema = z.preprocess((value) => {
    if (value === null || value === undefined || value === '') return undefined;

    const parsed = Number(String(value).replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : undefined;
}, z.number().positive().optional());

const dateSchema = z.preprocess((value) => {
    if (value === null || value === undefined || value === '') return undefined;

    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? undefined : date;
}, z.date());

const idSchema = z.object({
    id: positiveIntSchema,
});

export const addRollSchema = z.object({
    number: nonEmptyStringSchema,
    receivedDate: dateSchema,
    weight: requiredNumberSchema,
    width: requiredNumberSchema,
    thickness: requiredNumberSchema,
    grade: nonEmptyStringSchema.nullable().optional(),
    hardness: requiredNumberSchema,
    laserId: positiveIntSchema,
});

export const patchRollSchema = z.object({
    number: nonEmptyStringSchema.optional(),
    receivedDate: dateSchema.optional(),
    weight: optionalNumberSchema,
    width: optionalNumberSchema,
    thickness: optionalNumberSchema,
    grade: nonEmptyStringSchema.nullable().optional(),
    hardness: optionalNumberSchema,
    laserId: positiveIntSchema.optional(),
});

export const installRollSchema = z.object({
    machine: z.enum(SheetRollMachine),
    installDate: nonEmptyStringSchema,
    isPartial: z.boolean().default(false),
    partialWeight: optionalNumberSchema,
});

export const rollIdSchema = idSchema;
