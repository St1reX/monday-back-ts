import { z } from 'zod';
import {
    nullableDateSchema,
    nullableTextSchema,
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';
import { notificationTypeValues } from '../constants/notifications.const.js';

const nullablePositiveIntSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().int().positive().nullable(),
);

export const notificationIdSchema = z.object({
    id: positiveIntSchema,
});

const notificationFieldsSchema = z.object({
    departmentId: nullablePositiveIntSchema,
    moduleId: nullablePositiveIntSchema,
    title: nonEmptyStringSchema,
    message: nonEmptyStringSchema,
    link: nullableTextSchema,
    type: z.enum(notificationTypeValues),
    expiresAt: nullableDateSchema,
});

export const notificationSchema = z.object({
    departmentId: nullablePositiveIntSchema.optional().default(null),
    moduleId: nullablePositiveIntSchema.optional().default(null),
    title: nonEmptyStringSchema,
    message: nonEmptyStringSchema,
    link: nullableTextSchema.optional().default(null),
    type: z.enum(notificationTypeValues).optional().default('info'),
    expiresAt: nullableDateSchema.optional().default(null),
});

export const patchNotificationSchema = nonEmptyPatchSchema(
    notificationFieldsSchema,
    'Brak pól do aktualizacji.',
);
