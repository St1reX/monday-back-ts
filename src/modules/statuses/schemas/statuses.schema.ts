import { z } from 'zod';

import { statusScopes, editableStatusScopes } from '../constants/statuses.const.js';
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
    active: queryBooleanSchema.optional(),
});
const statusColorSchema = z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullable();
const editableScopeSchema = z.enum(editableStatusScopes);

const statusBusinessRolesSchema = z.object({
    isCutStatus: z.boolean().optional(),
    isTerminal: z.boolean().optional(),
    isArchiveStatus: z.boolean().optional(),
});

export const createEditableStatusSchema = z
    .object({
        scope: editableScopeSchema,
        departmentId: positiveIntSchema.nullable().optional(),
        label: nonEmptyStringSchema.max(120),
        color: statusColorSchema.optional().default('#64748b'),
        sortOrder: z.number().int().min(0).max(10_000).optional().default(0),
        active: z.boolean().optional().default(true),
    })
    .merge(statusBusinessRolesSchema)
    .superRefine((input, context) => {
        if (input.isCutStatus && (input.isTerminal || input.isArchiveStatus)) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['isTerminal'],
                message: 'Status wycięty nie może być terminalny.',
            });
        }

        if (
            input.scope === statusScopes.shortage &&
            input.departmentId !== null &&
            input.departmentId !== undefined
        ) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['departmentId'],
                message: 'Statusy braków są globalne.',
            });
        }

        if (input.scope === statusScopes.department_item && !input.departmentId) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['departmentId'],
                message: 'Wybierz dział dla statusu pozycji działowej.',
            });
        }

        if (input.scope !== statusScopes.shortage && input.isArchiveStatus) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['isArchiveStatus'],
                message: 'Status archiwalny dotyczy wyłącznie braków.',
            });
        }
    });

export const patchEditableStatusSchema = z
    .object({
        label: nonEmptyStringSchema.max(120).optional(),
        color: statusColorSchema.optional(),
        sortOrder: z.number().int().min(0).max(10_000).optional(),
        active: z.boolean().optional(),
    })
    .merge(statusBusinessRolesSchema)
    .refine((input) => Object.keys(input).length > 0, {
        message: 'Przekaż co najmniej jedno pole do aktualizacji statusu.',
    });
