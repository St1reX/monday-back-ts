import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const todoTaskIdSchema = z.object({ id: nonEmptyStringSchema });
export const getTodoTasksQuerySchema = z.object({
    isArchived: queryBooleanSchema,
    source: z.enum(['users', 'departments']).default('users'),
});

const assignmentIdsSchema = z
    .array(positiveIntSchema)
    .transform((ids) => [...new Set(ids)]);

const prioritySchema = z.number().int().min(1).max(5);

export const createTodoTaskSchema = z
    .object({
        text: nonEmptyStringSchema,
        priority: prioritySchema.default(1),
        assignees: assignmentIdsSchema.default([]),
        departmentIds: assignmentIdsSchema.default([]),
    })
    .strict()
    .refine((input) => Boolean(input.assignees.length) !== Boolean(input.departmentIds.length), {
        message: 'Przypisz zadanie do osób albo działów — wybierz przynajmniej jedną pozycję.',
    });

export const patchTodoTaskSchema = nonEmptyPatchSchema(
    z
        .object({
            text: nonEmptyStringSchema,
            priority: prioritySchema,
            assignees: assignmentIdsSchema,
            departmentIds: assignmentIdsSchema,
            isDone: z.boolean(),
            isArchived: z.boolean(),
        })
        .strict(),
).refine(
    (input) => {
        if (input.assignees === undefined && input.departmentIds === undefined) return true;
        if (input.assignees === undefined || input.departmentIds === undefined) return false;
        return Boolean(input.assignees.length) !== Boolean(input.departmentIds.length);
    },
    { message: 'Przy zmianie przypisania podaj osoby i działy, wypełniając tylko jedną z list.' },
);
