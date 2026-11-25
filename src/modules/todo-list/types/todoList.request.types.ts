import type { z } from 'zod';
import type {
    createTodoTaskSchema,
    getTodoTasksQuerySchema,
    patchTodoTaskSchema,
} from '../schemas/todoList.schema.js';

export type GetTodoTasksQuery = z.infer<typeof getTodoTasksQuerySchema>;
export type CreateTodoTaskRequest = z.infer<typeof createTodoTaskSchema>;
export type PatchTodoTaskRequest = z.infer<typeof patchTodoTaskSchema>;
