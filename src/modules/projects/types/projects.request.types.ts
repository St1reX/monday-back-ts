import type { z } from 'zod';
import type {
    addProjectCommentSchema,
    assignProjectTaskSchema,
    createProjectTaskSchema,
    getProjectTasksQuerySchema,
    patchProjectTaskSchema,
} from '../schemas/projects.schema.js';

export type GetProjectTasksQuery = z.infer<typeof getProjectTasksQuerySchema>;

export type CreateProjectTaskRequest = z.infer<typeof createProjectTaskSchema>;

export type PatchProjectTaskRequest = z.infer<typeof patchProjectTaskSchema>;

export type AddProjectCommentRequest = z.infer<typeof addProjectCommentSchema>;

export type AssignProjectTaskRequest = z.infer<typeof assignProjectTaskSchema>;
