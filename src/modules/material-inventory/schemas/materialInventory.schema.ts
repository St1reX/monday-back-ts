import { z } from 'zod';
import {
    nonEmptyStringSchema,
    idParamSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { materialRollMachineValues } from '../constants/materialInventory.constants.js';

function parseRollNumber(value: unknown): number | undefined {
    if (value === null || value === undefined || value === '') return undefined;

    const text = String(value).trim();
    if (text === '') return NaN;

    const parsed = Number(text.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : undefined;
}

const requiredNumberSchema = z.preprocess(parseRollNumber, z.number().positive());
const optionalNumberSchema = z.preprocess(parseRollNumber, z.number().positive().optional());
const hardnessNumberSchema = z.number().nonnegative();

const dateSchema = z.preprocess((value) => {
    if (value === null || value === undefined || value === '') return undefined;

    const date = moment(String(value));
    return date.isValid() ? date.toDate() : undefined;
}, z.date());

const idSchema = idParamSchema;

export const getRollsQuerySchema = z.object({
    archived: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
});

export const addRollSchema = z.object({
    number: nonEmptyStringSchema,
    receivedDate: dateSchema,
    weight: requiredNumberSchema,
    width: requiredNumberSchema,
    thickness: requiredNumberSchema,
    grade: nonEmptyStringSchema.nullable().optional(),
    hardness: z.preprocess(parseRollNumber, hardnessNumberSchema),
    laserId: positiveIntSchema.optional(),
});

export const patchRollSchema = z.object({
    number: nonEmptyStringSchema.optional(),
    receivedDate: dateSchema.optional(),
    weight: optionalNumberSchema,
    width: optionalNumberSchema,
    thickness: optionalNumberSchema,
    grade: nonEmptyStringSchema.nullable().optional(),
    hardness: z.preprocess(parseRollNumber, hardnessNumberSchema.optional()),
    laserId: positiveIntSchema.optional(),
});

export const installRollSchema = z.object({
    machine: z.enum(materialRollMachineValues),
    installDate: nonEmptyStringSchema,
    isPartial: z.boolean().default(false),
    partialWeight: optionalNumberSchema,
});

export const rollIdSchema = idSchema;
