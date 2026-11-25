import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    positiveIntSchema,
    queryBooleanSchema,
} from '../../../shared/schemas/common.schema.js';

export const todoTaskIdSchema = z.object({ id: nonEmptyStringSchema });
export const getTodoTasksQuerySchema = z.object({ isArchived: queryBooleanSchema });

const assigneesSchema = z
    .array(positiveIntSchema)
    .min(1, 'Przypisz zadanie przynajmniej jednej osobie.')
    .transform((userIds) => [...new Set(userIds)]);

export const createTodoTaskSchema = z
    .object({
        text: nonEmptyStringSchema,
        assignees: assigneesSchema,
    })
    .strict();

export const patchTodoTaskSchema = nonEmptyPatchSchema(
    z
        .object({
            text: nonEmptyStringSchema,
            assignees: assigneesSchema,
            isDone: z.boolean(),
            isArchived: z.boolean(),
        })
        .strict(),
);
