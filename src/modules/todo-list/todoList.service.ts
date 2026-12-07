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
    /** Zwraca użytkowników dostępnych do przypisania zadania, uporządkowanych według loginu. */
    async getUsers(): Promise<TodoUserResponse[]> {
        return repository.findUsers();
    }

    /**
     * Zwraca zadania według archiwizacji i źródła osobistego lub działowego, z niezrobionymi na początku.
     * Bez uprawnienia zarządzania listą ogranicza wynik do zadań autora, przypisanego użytkownika lub jego działów.
     */
    async getTasks(user: AppUser, query: GetTodoTasksQuery): Promise<TodoTaskResponse[]> {
        const tasks = await repository.findTasks({
            userId: user.id,
            canManage: this.canManageTodoList(user),
            departmentIds: user.access.departments.map((department) => department.departmentId),
            query,
        });

        return tasks.map(toTodoTaskResponse);
    }

    /** Zwraca zadanie po sprawdzeniu dostępu autora, przypisania użytkownika lub działu albo uprawnienia zarządzania listą. */
    async getTask(id: string, user: AppUser): Promise<TodoTaskResponse> {
        return toTodoTaskResponse(await this.ensureUserCanAccessTask(id, user));
    }

    /**
     * Tworzy zadanie z UUID po sprawdzeniu istnienia przypisanych użytkowników i działów.
     * Po zapisie powiadamia użytkowników przypisanych działów lub, bez działów, wskazane osoby, pomijając autora.
     * Błąd powiadomienia nie cofa zapisu zadania.
     */
    async createTask(input: CreateTodoTaskRequest, user: AppUser): Promise<TodoTaskResponse> {
        await this.ensureUsersExist(input.assignees);
        await this.ensureDepartmentsExist(input.departmentIds);

        const task = await repository.createTask({
            id: randomUUID(),
            userId: user.id,
            data: input,
        });

        const notification = {
            excludeUserId: user.id,
            title: 'Nowe przypisanie zadania',
            message: `Przypisano do Ciebie nowe zadanie: ${task.text}`,
            link: task.departments.length ? '/lista-zadan?source=departments' : '/lista-zadan',
        };
        if (task.departments.length) {
            await notificationsService.createForDepartments({
                ...notification,
                departmentIds: task.departments.map((assignment) => assignment.departmentId),
            });
        } else {
            await notificationsService.createNotification({
                ...notification,
                userIds: task.assignees.map((assignee) => assignee.userId),
            });
        }

        return toTodoTaskResponse(task);
    }

    /**
     * Aktualizuje dostępne zadanie; zmiana obu list przypisań wymaga autora lub uprawnienia zarządzania listą.
     * Archiwizuje tylko zadania wykonane, a cofnięcie wykonania usuwa archiwizację; zapis chroni warunek transakcyjny.
     * Brak aktualizacji zgłasza jako konflikt wymagający odświeżenia zadania.
     */
    async patchTask(
        id: string,
        input: PatchTodoTaskRequest,
        user: AppUser,
    ): Promise<TodoTaskResponse> {
        const task = await this.ensureUserCanAccessTask(id, user);

        if (input.assignees !== undefined && input.departmentIds !== undefined) {
            if (task.createdBy !== user.id && !this.canManageTodoList(user)) {
                throw new AppError(
                    ErrorNames.FORBIDDEN,
                    403,
                    'Brak uprawnień do zmiany przypisań zadania.',
                );
            }

            await this.ensureUsersExist(input.assignees);
            await this.ensureDepartmentsExist(input.departmentIds);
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

    /** Trwale usuwa dostępne zadanie, wymagając jego autora lub uprawnienia zarządzania listą. */
    async deleteTask(id: string, user: AppUser): Promise<void> {
        const task = await this.ensureUserCanAccessTask(id, user);
        if (task.createdBy !== user.id && !this.canManageTodoList(user)) {
            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do usunięcia zadania.');
        }

        await repository.deleteTask(id);
    }

    private canManageTodoList(user: AppUser): boolean {
        return hasModuleAccess(user, { module: modules.todoList, level: accessLevels.manage });
    }

    /** Dopuszcza autora, przypisanego użytkownika, członka przypisanego działu lub zarządzającego listą; pozostałych odrzuca błędem 403. */
    private async ensureUserCanAccessTask(id: string, user: AppUser) {
        const task = await repository.findTaskById(id);
        if (!task) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zadanie nie istnieje.');
        }

        const isAssignee = task.assignees.some((assignee) => assignee.userId === user.id);
        const isDepartmentMember = task.departments.some((assignment) =>
            user.access.departments.some(
                (department) => department.departmentId === assignment.departmentId,
            ),
        );
        if (
            task.createdBy === user.id ||
            isAssignee ||
            isDepartmentMember ||
            this.canManageTodoList(user)
        ) return task;

        throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak dostępu do tego zadania.');
    }

    private async ensureUsersExist(userIds: number[]): Promise<void> {
        if (!userIds.length) return;
        if ((await repository.countUsers(userIds)) === userIds.length) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przypisany użytkownik nie istnieje.');
    }

    private async ensureDepartmentsExist(departmentIds: number[]): Promise<void> {
        if (!departmentIds.length) return;
        if ((await repository.countDepartments(departmentIds)) === departmentIds.length) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przypisany dział nie istnieje.');
    }
}
