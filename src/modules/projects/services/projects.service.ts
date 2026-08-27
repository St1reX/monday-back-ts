import { randomUUID } from 'node:crypto';
import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { hasModuleAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { projectStatusCodes } from '../constants/projects.const.js';
import { toProjectStatusResponse, toProjectResponse } from '../mappers/project.mapper.js';
import { ProjectsRepository } from '../repository/projects.repository.js';
import {
    broadcastProjectAssigned,
    broadcastProjectCreated,
    broadcastProjectDeleted,
    broadcastProjectUpdated,
} from '../sockets/projectSockets.js';
import type {
    AssignProjectRequest,
    CreateProjectRequest,
    GetProjectsQuery,
    PatchProjectRequest,
} from '../types/projects.request.types.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import type {
    CreateProjectResponse,
    ProjectActionResponse,
    ProjectResponse,
    ProjectUnreadCountsResponse,
    ProjectUserResponse,
} from '../types/projects.response.types.js';

const projectsRepository = new ProjectsRepository();

export class ProjectsService {
    async getUsers(): Promise<ProjectUserResponse[]> {
        return projectsRepository.findUsers();
    }

    async getStatuses(): Promise<StatusResponse[]> {
        const statuses = await projectsRepository.findStatuses();

        const normalizedStatuses = new Map<string, StatusResponse>();

        statuses.map(toProjectStatusResponse).forEach((status) => {
            const normalizedCode = status.code;

            if (!normalizedStatuses.has(normalizedCode)) {
                normalizedStatuses.set(normalizedCode, {
                    ...status,
                    code: normalizedCode,
                });
            }
        });

        return [...normalizedStatuses.values()];
    }

    async getProjects(user: AppUser, query: GetProjectsQuery): Promise<ProjectResponse[]> {
        const projects = await projectsRepository.findProjects({
            userId: user.id,
            canManageProjects: this.hasProjectsManageAccess(user),
            query,
        });

        return projects.map(toProjectResponse);
    }

    async getProject(id: string, user: AppUser): Promise<ProjectResponse> {
        const project = await this.ensureUserCanAccessProject(id, user);

        return toProjectResponse(project);
    }

    async createProject(
        input: CreateProjectRequest,
        user: AppUser,
    ): Promise<CreateProjectResponse> {
        await this.ensureUsersExist(input.assignees || []);

        const status = await this.getStatusForProject(input.status);
        const project = await projectsRepository.createProject({
            id: randomUUID(),
            userId: user.id,
            statusId: status.id,
            data: input,
        });
        broadcastProjectCreated(project.id, user.id);

        return { id: project.id };
    }

    async patchProject(
        id: string,
        input: PatchProjectRequest,
        user: AppUser,
    ): Promise<ProjectResponse> {
        const project = await this.ensureUserCanAccessProject(id, user);

        if (input.assignees !== undefined && !this.canManageProject(user, project.createdBy)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do zmiany przypisań projektu.',
            );
        }

        await this.ensureUsersExist(input.assignees || []);

        const status = input.status ? await this.getStatusForProject(input.status) : null;
        const updatedProject = await projectsRepository.updateProject({
            id,
            userId: user.id,
            data: input,
            statusId: status?.id,
        });
        broadcastProjectUpdated(id, user.id);

        return toProjectResponse(updatedProject);
    }

    async deleteProject(id: string, user: AppUser): Promise<void> {
        const project = await this.ensureUserCanAccessProject(id, user);
        if (!this.canManageProject(user, project.createdBy)) {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do usunięcia projektu.');
        }

        await projectsRepository.deleteProject(id);
        await Promise.all(
            project.comments.map((comment) => deleteUploadFileByPublicPath(comment.image)),
        );
        broadcastProjectDeleted(id, user.id);
    }

    async assignUser(
        projectId: string,
        input: AssignProjectRequest,
        user: AppUser,
    ): Promise<ProjectActionResponse> {
        const project = await this.ensureUserCanAccessProject(projectId, user);
        if (!this.canManageProject(user, project.createdBy)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do przypisania użytkownika.',
            );
        }

        await this.ensureUsersExist([input.userId]);
        await projectsRepository.assignUser({
            projectId,
            userId: input.userId,
            assignedBy: user.id,
        });
        broadcastProjectAssigned(projectId, input.userId, user.id);

        return { message: 'User successfully assigned.' };
    }

    async unassignUser(
        projectId: string,
        userId: number,
        user: AppUser,
    ): Promise<ProjectActionResponse> {
        const project = await this.ensureUserCanAccessProject(projectId, user);
        if (!this.canManageProject(user, project.createdBy)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do usunięcia przypisania.',
            );
        }

        await projectsRepository.unassignUser(projectId, userId);
        broadcastProjectUpdated(projectId, user.id);

        return { message: 'User successfully unassigned.' };
    }

    async getUnreadCounts(user: AppUser): Promise<ProjectUnreadCountsResponse> {
        const projects = await projectsRepository.findProjects({
            userId: user.id,
            canManageProjects: this.hasProjectsManageAccess(user),
            query: {},
        });

        return projectsRepository.findUnreadCounts(
            projects.map((project) => project.id),
            user.id,
        );
    }

    async markProjectAsRead(projectId: string, user: AppUser): Promise<ProjectActionResponse> {
        await this.ensureUserCanAccessProject(projectId, user);
        await projectsRepository.markProjectAsRead(projectId, user.id);

        return { message: 'Project successfully marked as read.' };
    }

    async ensureUserCanAccessProject(id: string, user: AppUser) {
        const project = await projectsRepository.findProjectById(id);
        if (!project) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Projekt nie istnieje.');
        }

        const isAssignee = project.assignees.some((assignee) => assignee.userId === user.id);
        if (this.hasProjectsManageAccess(user) || project.createdBy === user.id || isAssignee)
            return project;

        throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak dostępu do tego projektu.');
    }

    hasProjectsManageAccess(user: AppUser): boolean {
        return hasModuleAccess(user, {
            module: modules.projects,
            level: accessLevels.manage,
        });
    }

    private canManageProject(user: AppUser, createdBy: number): boolean {
        return this.hasProjectsManageAccess(user) || createdBy === user.id;
    }

    private async getStatusForProject(code: string = projectStatusCodes.todo) {
        const status =
            code === projectStatusCodes.todo
                ? (await projectsRepository.findDefaultStatus()) ||
                  (await projectsRepository.findStatusByCode(projectStatusCodes.todo))
                : await projectsRepository.findStatusByCode(code);

        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status projektu nie istnieje.');
    }

    private async ensureUsersExist(userIds: number[]): Promise<void> {
        await Promise.all(
            userIds.map(async (userId) => {
                const exists = await projectsRepository.userExists(userId);
                if (exists) return;

                throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Użytkownik nie istnieje.');
            }),
        );
    }
}
