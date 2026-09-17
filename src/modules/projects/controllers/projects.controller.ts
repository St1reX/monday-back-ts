import type { NextFunction, Request, Response } from "express";
import {
  assignProjectSchema,
  createProjectSchema,
  getProjectsQuerySchema,
  patchProjectSchema,
  projectAssigneeIdSchema,
  projectIdSchema,
} from "../schemas/projects.schema.js";
import type { StatusResponse } from "../../statuses/types/responses/statuses.response.types.js";
import { ProjectsService } from "../services/projects.service.js";
import type {
  CreateProjectResponse,
  ProjectActionResponse,
  ProjectResponse,
  ProjectUnreadCountsResponse,
  ProjectUserResponse,
} from "../types/responses/projects.response.types.js";

const projectsService = new ProjectsService();

export class ProjectsController {
  async getUsers(
    _req: Request,
    res: Response<ProjectUserResponse[]>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const users = await projectsService.getUsers();

      res.json(users);
    } catch (error) {
      next(error);
    }
  }

  async getStatuses(
    _req: Request,
    res: Response<StatusResponse[]>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const statuses = await projectsService.getStatuses();

      res.json(statuses);
    } catch (error) {
      next(error);
    }
  }

  async getProjects(
    req: Request,
    res: Response<ProjectResponse[]>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = getProjectsQuerySchema.parse(req.query);
      const projects = await projectsService.getProjects(
        req.session.user!,
        query,
      );

      res.json(projects);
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
      const counts = await projectsService.getUnreadCounts(req.session.user!);

      res.json(counts);
    } catch (error) {
      next(error);
    }
  }

  async getProject(
    req: Request,
    res: Response<ProjectResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = projectIdSchema.parse(req.params);
      const project = await projectsService.getProject(
        params.id,
        req.session.user!,
      );

      res.json(project);
    } catch (error) {
      next(error);
    }
  }

  async createProject(
    req: Request,
    res: Response<CreateProjectResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = createProjectSchema.parse(req.body);
      const project = await projectsService.createProject(
        input,
        req.session.user!,
      );

      res.status(201).json(project);
    } catch (error) {
      next(error);
    }
  }

  async patchProject(
    req: Request,
    res: Response<ProjectResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = projectIdSchema.parse(req.params);
      const input = patchProjectSchema.parse(req.body);
      const project = await projectsService.patchProject(
        params.id,
        input,
        req.session.user!,
      );

      res.json(project);
    } catch (error) {
      next(error);
    }
  }

  async deleteProject(
    req: Request,
    res: Response<ProjectActionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = projectIdSchema.parse(req.params);

      await projectsService.deleteProject(params.id, req.session.user!);

      res.json({ message: "Project successfully deleted." });
    } catch (error) {
      next(error);
    }
  }

  async assignUser(
    req: Request,
    res: Response<ProjectActionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = projectIdSchema.parse(req.params);
      const input = assignProjectSchema.parse(req.body);
      const result = await projectsService.assignUser(
        params.id,
        input,
        req.session.user!,
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async unassignUser(
    req: Request,
    res: Response<ProjectActionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = projectIdSchema
        .merge(projectAssigneeIdSchema)
        .parse(req.params);
      const result = await projectsService.unassignUser(
        params.id,
        params.userId,
        req.session.user!,
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async markProjectAsRead(
    req: Request,
    res: Response<ProjectActionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = projectIdSchema.parse(req.params);
      const result = await projectsService.markProjectAsRead(
        params.id,
        req.session.user!,
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}
