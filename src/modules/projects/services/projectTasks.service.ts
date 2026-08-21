import { randomBytes } from 'node:crypto';
import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { accessLevels, hasRequiredAccessLevel } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { projectTaskStatusCodes } from '../constants/projects.const.js';
import { toProjectTaskResponse } from '../mappers/project.mapper.js';
import { ProjectsRepository } from '../repository/projects.repository.js';
import {
    broadcastProjectTaskAssigned,
    broadcastProjectTaskCreated,
    broadcastProjectTaskDeleted,
    broadcastProjectTaskUpdated,
} from '../sockets/projectSockets.js';
import type {
    AssignProjectTaskRequest,
    CreateProjectTaskRequest,
    GetProjectTasksQuery,
    PatchProjectTaskRequest,
} from '../types/projects.request.types.js';
import type {
    CreateProjectTaskResponse,
    ProjectActionResponse,
    ProjectTaskResponse,
    ProjectUnreadCountsResponse,
} from '../types/projects.response.types.js';

const projectsRepository = new ProjectsRepository();

export class ProjectTasksService {
    async getTasks(user: AppUser, query: GetProjectTasksQuery): Promise<ProjectTaskResponse[]> {
        const tasks = await projectsRepository.findTasks({
            userId: user.id,
            canManageProjects: this.canManageProjects(user),
            query,
            recentFrom: this.createRecentTaskDate(),
        });

        return tasks.map(toProjectTaskResponse);
    }

    async getTask(id: string, user: AppUser): Promise<ProjectTaskResponse> {
        const task = await this.ensureUserCanAccessTask(id, user);

        return toProjectTaskResponse(task);
    }

    async createTask(input: CreateProjectTaskRequest, user: AppUser): Promise<CreateProjectTaskResponse> {
        await this.ensureCategoryExists(input.categoryId);
        await this.ensureUsersExist(input.assignees || []);

        const status = input.status
            ? await this.ensureStatusExists(input.status)
            : await this.ensureDefaultStatusExists();
        const task = await projectsRepository.createTask({
            id: this.createTaskId(),
            userId: user.id,
            statusId: status.id,
            data: input,
        });
        broadcastProjectTaskCreated(task.id, user.id);

        return { id: task.id };
    }

    async patchTask(id: string, input: PatchProjectTaskRequest, user: AppUser): Promise<ProjectTaskResponse> {
        const task = await this.ensureUserCanAccessTask(id, user);

        if (input.assignees !== undefined && !this.canManageTask(user, task)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do zmiany przypisań zadania.',
            );
        }

        await this.ensureCategoryExists(input.categoryId);
        await this.ensureUsersExist(input.assignees || []);

        const status = input.status ? await this.ensureStatusExists(input.status) : null;
        const updatedTask = await projectsRepository.updateTask({
            id,
            userId: user.id,
            data: input,
            statusId: status?.id,
        });
        broadcastProjectTaskUpdated(id, user.id);

        return toProjectTaskResponse(updatedTask);
    }

    async deleteTask(id: string, user: AppUser): Promise<void> {
        const task = await this.ensureUserCanAccessTask(id, user);
        if (!this.canManageTask(user, task)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do usunięcia zadania.',
            );
        }

        await projectsRepository.deleteTask(id);
        await Promise.all(task.comments.map((comment) => deleteUploadFileByPublicPath(comment.image)));
        broadcastProjectTaskDeleted(id, user.id);
    }

    async assignUser(
        taskId: string,
        input: AssignProjectTaskRequest,
        user: AppUser,
    ): Promise<ProjectActionResponse> {
        const task = await this.ensureUserCanAccessTask(taskId, user);
        if (!this.canManageTask(user, task)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do przypisania użytkownika.',
            );
        }

        await this.ensureUsersExist([input.userId]);
        await projectsRepository.assignUser({
            taskId,
            userId: input.userId,
            assignedBy: user.id,
        });
        broadcastProjectTaskAssigned(taskId, input.userId, user.id);

        return { message: 'User successfully assigned.' };
    }

    async unassignUser(taskId: string, userId: number, user: AppUser): Promise<ProjectActionResponse> {
        const task = await this.ensureUserCanAccessTask(taskId, user);
        if (!this.canManageTask(user, task)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do usunięcia przypisania.',
            );
        }

        await projectsRepository.unassignUser(taskId, userId);
        broadcastProjectTaskUpdated(taskId, user.id);

        return { message: 'User successfully unassigned.' };
    }

    async getUnreadCounts(user: AppUser): Promise<ProjectUnreadCountsResponse> {
        const tasks = await projectsRepository.findTasks({
            userId: user.id,
            canManageProjects: this.canManageProjects(user),
            query: {},
            recentFrom: this.createRecentTaskDate(),
        });

        return projectsRepository.findUnreadCounts(tasks.map((task) => task.id), user.id);
    }

    async markTaskAsRead(taskId: string, user: AppUser): Promise<ProjectActionResponse> {
        await this.ensureUserCanAccessTask(taskId, user);
        await projectsRepository.markTaskAsRead(taskId, user.id);

        return { message: 'Task successfully marked as read.' };
    }

    async ensureUserCanAccessTask(id: string, user: AppUser) {
        const task = await projectsRepository.findTaskById(id);
        if (!task) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Zadanie projektu nie istnieje.',
            );
        }

        const isAssignee = task.assignees.some((assignee) => assignee.userId === user.id);
        if (this.canManageProjects(user) || task.createdBy === user.id || isAssignee) return task;

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak dostępu do tego zadania.',
        );
    }

    canManageProjects(user: AppUser): boolean {
        return user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.projects &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
    }

    private createTaskId(): string {
        return `task_${Date.now()}_${randomBytes(4).toString('hex')}`;
    }

    private createRecentTaskDate(): Date {
        const date = new Date();
        date.setDate(date.getDate() - 7);

        return date;
    }

    private canManageTask(user: AppUser, task: Awaited<ReturnType<ProjectsRepository['findTaskById']>>): boolean {
        return this.canManageProjects(user) || task?.createdBy === user.id;
    }

    private async ensureStatusExists(code: string) {
        const status = await projectsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status zadania nie istnieje.',
        );
    }

    private async ensureDefaultStatusExists() {
        const status = await projectsRepository.findDefaultStatus();
        if (status) return status;

        return this.ensureStatusExists(projectTaskStatusCodes.todo);
    }

    private async ensureCategoryExists(categoryId?: string | null): Promise<void> {
        if (!categoryId) return;

        const exists = await projectsRepository.categoryExists(categoryId);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Kategoria projektu nie istnieje.',
        );
    }

    private async ensureUsersExist(userIds: number[]): Promise<void> {
        await Promise.all(userIds.map(async (userId) => {
            const exists = await projectsRepository.userExists(userId);
            if (exists) return;

            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Użytkownik nie istnieje.',
            );
        }));
    }
}
