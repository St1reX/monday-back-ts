import { randomUUID } from 'node:crypto';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { hasModuleAccess } from '../../shared/access/access.service.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import type { AppUser } from '../../types/appUser.types.js';
import { toTodoTaskResponse } from './mappers/todoTask.mapper.js';
import { TodoListRepository } from './repository/todoList.repository.js';
import type {
    CreateTodoTaskRequest,
    GetTodoTasksQuery,
    PatchTodoTaskRequest,
} from './types/todoList.request.types.js';
import type { TodoTaskResponse, TodoUserResponse } from './types/todoList.response.types.js';

const repository = new TodoListRepository();

export class TodoListService {
    async getUsers(): Promise<TodoUserResponse[]> {
        return repository.findUsers();
    }

    async getTasks(user: AppUser, query: GetTodoTasksQuery): Promise<TodoTaskResponse[]> {
        const tasks = await repository.findTasks({
            userId: user.id,
            canManage: this.hasManageAccess(user),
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
        return toTodoTaskResponse(task);
    }

    async patchTask(
        id: string,
        input: PatchTodoTaskRequest,
        user: AppUser,
    ): Promise<TodoTaskResponse> {
        const task = await this.ensureUserCanAccessTask(id, user);

        if (input.assignees !== undefined) {
            if (!this.canManageTask(user, task.createdBy)) {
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

        return toTodoTaskResponse(updatedTask);
    }

    async deleteTask(id: string, user: AppUser): Promise<void> {
        const task = await this.ensureUserCanAccessTask(id, user);
        if (!this.canManageTask(user, task.createdBy)) {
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
        if (this.canManageTask(user, task.createdBy) || isAssignee) return task;

        throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak dostępu do tego zadania.');
    }

    private hasManageAccess(user: AppUser): boolean {
        return hasModuleAccess(user, { module: modules.todoList, level: accessLevels.manage });
    }

    private canManageTask(user: AppUser, createdBy: number): boolean {
        return this.hasManageAccess(user) || createdBy === user.id;
    }

    private async ensureUsersExist(userIds: number[]): Promise<void> {
        if ((await repository.countUsers(userIds)) === userIds.length) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przypisany użytkownik nie istnieje.');
    }
}
