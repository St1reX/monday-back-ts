import { randomUUID } from 'node:crypto';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { hasModuleAccess } from '../../shared/access/access.service.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import type { AppUser } from '../../types/appUser.types.js';
import { NotificationsService } from '../notifications/services/notifications.service.js';
import { toTodoTaskResponse } from './mappers/todoTask.mapper.js';
import { TodoListRepository } from './repository/todoList.repository.js';
import type {
    CreateTodoTaskRequest,
    GetTodoTasksQuery,
    PatchTodoTaskRequest,
} from './types/todoList.request.types.js';
import type { TodoTaskResponse, TodoUserResponse } from './types/todoList.response.types.js';

const repository = new TodoListRepository();
const notificationsService = new NotificationsService();

export class TodoListService {
    async getUsers(): Promise<TodoUserResponse[]> {
        return repository.findUsers();
    }

    async getTasks(user: AppUser, query: GetTodoTasksQuery): Promise<TodoTaskResponse[]> {
        const tasks = await repository.findTasks({
            userId: user.id,
            canManage: this.canManageTodoList(user),
            query,
        });

        return tasks.map(toTodoTaskResponse);
    }

    async getTask(id: string, user: AppUser): Promise<TodoTaskResponse> {
        return toTodoTaskResponse(await this.ensureUserCanAccessTask(id, user));
    }

    async createTask(input: CreateTodoTaskRequest, user: AppUser): Promise<TodoTaskResponse> {
        await this.ensureUsersExist(input.assignees);

        const task = await repository.createTask({
            id: randomUUID(),
            userId: user.id,
            data: input,
        });

        await notificationsService.createNotification({
            userIds: task.assignees.map((assignee) => assignee.userId),
            title: 'Nowe przypisanie zadania',
            message: `Przypisano do Ciebie nowe zadanie: ${task.text}`,
            link: '/lista-zadan',
        });

        return toTodoTaskResponse(task);
    }

    async patchTask(
        id: string,
        input: PatchTodoTaskRequest,
        user: AppUser,
    ): Promise<TodoTaskResponse> {
        const task = await this.ensureUserCanAccessTask(id, user);

        if (input.assignees !== undefined) {
            if (task.createdBy !== user.id && !this.canManageTodoList(user)) {
                throw new AppError(
                    ErrorNames.FORBIDDEN,
                    403,
                    'Brak uprawnień do zmiany przypisań zadania.',
                );
            }

            await this.ensureUsersExist(input.assignees);
        }

        if (input.isArchived === true && !(input.isDone ?? task.isDone)) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Archiwizować można tylko zrobione zadania.',
            );
        }

        const data = input.isDone === false ? { ...input, isArchived: false } : input;
        const updatedTask = await repository.updateTask({ id, userId: user.id, data });
        if (!updatedTask) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Zadanie zostało zmienione. Odśwież listę i spróbuj ponownie.',
            );
        }

        if (input.assignees !== undefined) {
            const previousAssigneeIds = new Set(task.assignees.map((assignee) => assignee.userId));

            await notificationsService.createNotification({
                userIds: updatedTask.assignees
                    .filter((assignee) => !previousAssigneeIds.has(assignee.userId))
                    .map((assignee) => assignee.userId),
                title: 'Nowe przypisanie zadania',
                message: `Przypisano do Ciebie nowe zadanie: ${updatedTask.text}`,
                link: '/lista-zadan',
            });
        }

        return toTodoTaskResponse(updatedTask);
    }

    async deleteTask(id: string, user: AppUser): Promise<void> {
        const task = await this.ensureUserCanAccessTask(id, user);
        if (task.createdBy !== user.id && !this.canManageTodoList(user)) {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do usunięcia zadania.');
        }

        await repository.deleteTask(id);
    }

    private async ensureUserCanAccessTask(id: string, user: AppUser) {
        const task = await repository.findTaskById(id);
        if (!task) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zadanie nie istnieje.');
        }

        const isAssignee = task.assignees.some((assignee) => assignee.userId === user.id);
        if (task.createdBy === user.id || isAssignee || this.canManageTodoList(user)) return task;

        throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak dostępu do tego zadania.');
    }

    private canManageTodoList(user: AppUser): boolean {
        return hasModuleAccess(user, { module: modules.todoList, level: accessLevels.manage });
    }

    private async ensureUsersExist(userIds: number[]): Promise<void> {
        if ((await repository.countUsers(userIds)) === userIds.length) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przypisany użytkownik nie istnieje.');
    }
}
