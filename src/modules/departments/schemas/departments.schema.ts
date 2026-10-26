import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nonEmptyPatchSchema,
    idParamSchema,
    nullableTextSchema,
    queryBooleanSchema,
    slugSchema,
} from '../../../shared/schemas/common.schema.js';

export const departmentIdSchema = idParamSchema;

export const getDepartmentsQuerySchema = z.object({
    active: queryBooleanSchema.transform((value) => value ?? true),
});

export const addDepartmentSchema = z.object({
    slug: slugSchema,
    name: nonEmptyStringSchema,
    shortcut: nullableTextSchema.optional(),
    active: z.boolean().optional(),
});

const departmentSettingsSchema = z.object({
    notificationRecipientUserId: z.number().int().positive().nullable().optional(),
    defaultPrintClientId: z.number().int().positive().nullable().optional(),
    overrideShortageQuantityWithMoq: z.boolean().optional(),
    autoCreatePrintJobForShortage: z.boolean().optional(),
});

export const patchDepartmentSchema = nonEmptyPatchSchema(
    addDepartmentSchema.merge(departmentSettingsSchema),
    'Nie podano danych do aktualizacji działu.',
);
