import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Podaj datę w formacie YYYY-MM-DD.');
const timeMinutesSchema = z.coerce.number().int().min(0).max(1439);

export const scheduleEntryIdSchema = z.object({
    id: positiveIntSchema,
});

export const getScheduleEntriesQuerySchema = z.object({
    departmentSlug: nonEmptyStringSchema.optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
});

export const addScheduleEntrySchema = z.object({
    departmentSlug: nonEmptyStringSchema,
    workDate: dateOnlySchema,
    machineName: nonEmptyStringSchema,
    personName: nonEmptyStringSchema,
    timeMinutes: timeMinutesSchema,
});

export const patchScheduleEntrySchema = nonEmptyPatchSchema(
    z.object({
        departmentSlug: nonEmptyStringSchema,
        workDate: dateOnlySchema,
        machineName: nonEmptyStringSchema,
        personName: nonEmptyStringSchema,
        timeMinutes: timeMinutesSchema,
    }),
    'Nie podano danych do aktualizacji wpisu grafiku.',
);
