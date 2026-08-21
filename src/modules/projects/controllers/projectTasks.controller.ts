import type { NextFunction, Request, Response } from 'express';
import {
    assignProjectTaskSchema,
    createProjectTaskSchema,
    getProjectTasksQuerySchema,
    patchProjectTaskSchema,
    projectTaskAssigneeIdSchema,
    projectTaskIdSchema,
} from '../schemas/projects.schema.js';
import { ProjectTasksService } from '../services/projectTasks.service.js';
import type {
    CreateProjectTaskResponse,
    ProjectActionResponse,
    ProjectTaskResponse,
    ProjectUnreadCountsResponse,
} from '../types/projects.response.types.js';

const projectTasksService = new ProjectTasksService();

export class ProjectTasksController {
    async getTasks(req: Request, res: Response<ProjectTaskResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getProjectTasksQuerySchema.parse(req.query);
            const tasks = await projectTasksService.getTasks(req.session.user!, query);

            res.json(tasks);
        } catch (error) {
            next(error);
        }
    }

    async getUnreadCounts(
        req: Request,
        res: Response<ProjectUnreadCountsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const counts = await projectTasksService.getUnreadCounts(req.session.user!);

            res.json(counts);
        } catch (error) {
            next(error);
        }
    }

    async getTask(req: Request, res: Response<ProjectTaskResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);
            const task = await projectTasksService.getTask(params.id, req.session.user!);

            res.json(task);
        } catch (error) {
            next(error);
        }
    }

    async createTask(req: Request, res: Response<CreateProjectTaskResponse>, next: NextFunction): Promise<void> {
        try {
            const input = createProjectTaskSchema.parse(req.body);
            const task = await projectTasksService.createTask(input, req.session.user!);

            res.status(201).json(task);
        } catch (error) {
            next(error);
        }
    }

    async patchTask(req: Request, res: Response<ProjectTaskResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);
            const input = patchProjectTaskSchema.parse(req.body);
            const task = await projectTasksService.patchTask(params.id, input, req.session.user!);

            res.json(task);
        } catch (error) {
            next(error);
        }
    }

    async deleteTask(req: Request, res: Response<ProjectActionResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);

            await projectTasksService.deleteTask(params.id, req.session.user!);

            res.json({ message: 'Task successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async assignUser(req: Request, res: Response<ProjectActionResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);
            const input = assignProjectTaskSchema.parse(req.body);
            const result = await projectTasksService.assignUser(params.id, input, req.session.user!);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async unassignUser(req: Request, res: Response<ProjectActionResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.merge(projectTaskAssigneeIdSchema).parse(req.params);
            const result = await projectTasksService.unassignUser(params.id, params.userId, req.session.user!);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async markTaskAsRead(req: Request, res: Response<ProjectActionResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);
            const result = await projectTasksService.markTaskAsRead(params.id, req.session.user!);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }
}
