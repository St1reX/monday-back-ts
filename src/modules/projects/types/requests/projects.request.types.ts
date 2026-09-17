import type { z } from 'zod';
import type {
    addProjectCommentSchema,
    assignProjectSchema,
    createProjectSchema,
    getProjectsQuerySchema,
    patchProjectSchema,
} from '../../schemas/projects.schema.js';

export type GetProjectsQuery = z.infer<typeof getProjectsQuerySchema>;

export type CreateProjectRequest = z.infer<typeof createProjectSchema>;

export type PatchProjectRequest = z.infer<typeof patchProjectSchema>;

export type AddProjectCommentRequest = z.infer<typeof addProjectCommentSchema>;

export type AssignProjectRequest = z.infer<typeof assignProjectSchema>;
