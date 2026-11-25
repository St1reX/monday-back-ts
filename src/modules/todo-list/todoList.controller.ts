import type { NextFunction, Request, Response } from 'express';
import {
    createTodoTaskSchema,
    getTodoTasksQuerySchema,
    patchTodoTaskSchema,
    todoTaskIdSchema,
} from './schemas/todoList.schema.js';
import { TodoListService } from './todoList.service.js';
import type {
    TodoTaskActionResponse,
    TodoTaskResponse,
    TodoUserResponse,
} from './types/todoList.response.types.js';

const service = new TodoListService();

export class TodoListController {
    async getUsers(
        _req: Request,
        res: Response<TodoUserResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            res.json(await service.getUsers());
        } catch (error) {
            next(error);
        }
    }

    async getTasks(
        req: Request,
        res: Response<TodoTaskResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getTodoTasksQuerySchema.parse(req.query);
            res.json(await service.getTasks(req.session.user!, query));
        } catch (error) {
            next(error);
        }
    }

    async getTask(
        req: Request,
        res: Response<TodoTaskResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const { id } = todoTaskIdSchema.parse(req.params);
            res.json(await service.getTask(id, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async createTask(
        req: Request,
        res: Response<TodoTaskResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createTodoTaskSchema.parse(req.body);
            res.status(201).json(await service.createTask(input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async patchTask(
        req: Request,
        res: Response<TodoTaskResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const { id } = todoTaskIdSchema.parse(req.params);
            const input = patchTodoTaskSchema.parse(req.body);
            res.json(await service.patchTask(id, input, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async deleteTask(
        req: Request,
        res: Response<TodoTaskActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const { id } = todoTaskIdSchema.parse(req.params);
            await service.deleteTask(id, req.session.user!);
            res.json({ message: 'Zadanie usunięte.' });
        } catch (error) {
            next(error);
        }
    }
}
