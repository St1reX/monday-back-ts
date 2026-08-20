import { z } from 'zod';
import { SheetRollMachine } from '@prisma/client';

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
    id: z.coerce.number().int().positive(),
});

export const addRollSchema = z.object({
    number: z.string().trim().min(1),
    receivedDate: dateSchema,
    weight: requiredNumberSchema,
    width: requiredNumberSchema,
    thickness: requiredNumberSchema,
    grade: z.string().trim().min(1).nullable().optional(),
    hardness: requiredNumberSchema,
    laserId: z.coerce.number().int().positive(),
});

export const patchRollSchema = z.object({
    number: z.string().trim().min(1).optional(),
    receivedDate: dateSchema.optional(),
    weight: optionalNumberSchema,
    width: optionalNumberSchema,
    thickness: optionalNumberSchema,
    grade: z.string().trim().min(1).nullable().optional(),
    hardness: optionalNumberSchema,
    laserId: z.coerce.number().int().positive().optional(),
});

export const installRollSchema = z.object({
    machine: z.enum(SheetRollMachine),
    installDate: z.string().trim().min(1),
    isPartial: z.boolean().default(false),
    partialWeight: optionalNumberSchema,
});

export const rollIdSchema = idSchema;
