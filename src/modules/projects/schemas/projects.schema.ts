import { z } from 'zod';
import { nonEmptyPatchSchema, nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export const projectTaskIdSchema = z.object({
    id: nonEmptyStringSchema,
});

export const projectTaskCommentIdSchema = z.object({
    commentId: positiveIntSchema,
});

export const projectTaskAssigneeIdSchema = z.object({
    userId: positiveIntSchema,
});

export const getProjectTasksQuerySchema = z.object({
    category: nonEmptyStringSchema.optional(),
    status: nonEmptyStringSchema.optional(),
});

export const createProjectTaskSchema = z.object({
    title: nonEmptyStringSchema,
    description: z.string().trim().optional(),
    categoryId: nonEmptyStringSchema.nullable().optional(),
    status: nonEmptyStringSchema.optional(),
    assignees: z.array(positiveIntSchema).optional(),
});

export const patchProjectTaskSchema = nonEmptyPatchSchema(createProjectTaskSchema, 'Brak pól do aktualizacji.');

export const addProjectCommentSchema = z.object({
    comment: nonEmptyStringSchema,
});

export const assignProjectTaskSchema = z.object({
    userId: positiveIntSchema,
});
