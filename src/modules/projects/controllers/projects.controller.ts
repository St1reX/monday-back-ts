import type { NextFunction, Request, Response } from 'express';
import { ProjectsService } from '../services/projects.service.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import type {
    ProjectCategoryResponse,
    ProjectUserResponse,
} from '../types/projects.response.types.js';

const projectsService = new ProjectsService();

export class ProjectsController {
    async getUsers(_req: Request, res: Response<ProjectUserResponse[]>, next: NextFunction): Promise<void> {
        try {
            const users = await projectsService.getUsers();

            res.json(users);
        } catch (error) {
            next(error);
        }
    }

    async getCategories(req: Request, res: Response<ProjectCategoryResponse[]>, next: NextFunction): Promise<void> {
        try {
            const categories = await projectsService.getCategories(req.session.user!);

            res.json(categories);
        } catch (error) {
            next(error);
        }
    }

    async getStatuses(_req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            const statuses = await projectsService.getStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }
}
