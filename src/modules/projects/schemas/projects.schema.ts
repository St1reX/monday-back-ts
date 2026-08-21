import { z } from 'zod';

export const projectTaskIdSchema = z.object({
    id: z.string().trim().min(1),
});

export const projectTaskCommentIdSchema = z.object({
    commentId: z.coerce.number().int().positive(),
});

export const projectTaskAssigneeIdSchema = z.object({
    userId: z.coerce.number().int().positive(),
});

export const getProjectTasksQuerySchema = z.object({
    category: z.string().trim().min(1).optional(),
    status: z.string().trim().min(1).optional(),
});

export const createProjectTaskSchema = z.object({
    title: z.string().trim().min(1),
    description: z.string().trim().optional(),
    categoryId: z.string().trim().min(1).nullable().optional(),
    status: z.string().trim().min(1).optional(),
    assignees: z.array(z.coerce.number().int().positive()).optional(),
});

export const patchProjectTaskSchema = createProjectTaskSchema.partial().refine(
    (input) => Object.keys(input).length > 0,
    { message: 'Brak pól do aktualizacji.' },
);

export const addProjectCommentSchema = z.object({
    comment: z.string().trim().min(1),
});

export const assignProjectTaskSchema = z.object({
    userId: z.coerce.number().int().positive(),
});
