import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    CreateTodoTaskRequest,
    GetTodoTasksQuery,
    PatchTodoTaskRequest,
} from '../types/todoList.request.types.js';

const taskInclude = {
    departments: {
        include: {
            department: { select: { id: true, slug: true, name: true, shortcut: true, color: true } },
        },
        orderBy: { department: { name: 'asc' } },
    },
    creator: { select: { username: true } },
    assignees: {
        include: { user: { select: { username: true, avatar: true } } },
        orderBy: { assignedAt: 'asc' },
    },
} satisfies Prisma.TodoTaskInclude;

export type TodoTaskWithDetails = Prisma.TodoTaskGetPayload<{ include: typeof taskInclude }>;

export class TodoListRepository {
    async findUsers() {
        return prisma.appUser.findMany({
            orderBy: { username: 'asc' },
            select: { id: true, username: true, avatar: true },
        });
    }

    async countUsers(userIds: number[]): Promise<number> {
        return prisma.appUser.count({ where: { id: { in: userIds } } });
    }

    async countDepartments(departmentIds: number[]): Promise<number> {
        return prisma.department.count({ where: { id: { in: departmentIds } } });
    }

    async findTasks(input: {
        userId: number;
        canManage: boolean;
        departmentIds: number[];
        query: GetTodoTasksQuery;
    }): Promise<TodoTaskWithDetails[]> {
        return prisma.todoTask.findMany({
            where: {
                isArchived: input.query.isArchived ?? false,
                departments: input.query.source === 'departments' ? { some: {} } : { none: {} },
                ...(input.canManage
                    ? {}
                    : {
                          OR: [
                              { createdBy: input.userId },
                              { assignees: { some: { userId: input.userId } } },
                              {
                                  departments: { some: { departmentId: { in: input.departmentIds } } },
                              },
                          ],
                      }),
            },
            include: taskInclude,
            orderBy: [{ isDone: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
        });
    }

    async findTaskById(id: string): Promise<TodoTaskWithDetails | null> {
        return prisma.todoTask.findUnique({ where: { id }, include: taskInclude });
    }

    async createTask(input: {
        id: string;
        userId: number;
        data: CreateTodoTaskRequest;
    }): Promise<TodoTaskWithDetails> {
        return prisma.todoTask.create({
            data: {
                id: input.id,
                text: input.data.text,
                priority: input.data.priority,
                createdBy: input.userId,
                departments: {
                    create: input.data.departmentIds.map((departmentId) => ({ departmentId })),
                },
                assignees: {
                    create: input.data.assignees.map((userId) => ({
                        userId,
                        assignedBy: input.userId,
                    })),
                },
            },
            include: taskInclude,
        });
    }

    async updateTask(input: {
        id: string;
        userId: number;
        data: PatchTodoTaskRequest;
    }): Promise<TodoTaskWithDetails | null> {
        return prisma.$transaction(async (transaction) => {
            // Warunek w UPDATE chroni archiwizację przed równoczesnym cofnięciem wykonania.
            const updated = await transaction.todoTask.updateMany({
                where: {
                    id: input.id,
                    ...(input.data.isArchived === true && input.data.isDone !== true
                        ? { isDone: true }
                        : {}),
                },
                data: {
                    text: input.data.text,
                    priority: input.data.priority,
                    isDone: input.data.isDone,
                    isArchived: input.data.isArchived,
                    // Zapewnia UPDATE i blokadę wiersza również przy zmianie samych przypisań.
                    updatedAt: new Date(),
                },
            });

            if (updated.count === 0) return null;

            if (input.data.assignees !== undefined) {
                await transaction.todoTaskAssignee.deleteMany({
                    where: { taskId: input.id, userId: { notIn: input.data.assignees } },
                });
                await transaction.todoTaskAssignee.createMany({
                    data: input.data.assignees.map((userId) => ({
                        taskId: input.id,
                        userId,
                        assignedBy: input.userId,
                    })),
                    skipDuplicates: true,
                });
            }

            if (input.data.departmentIds !== undefined) {
                await transaction.todoTaskDepartment.deleteMany({
                    where: { taskId: input.id, departmentId: { notIn: input.data.departmentIds } },
                });
                await transaction.todoTaskDepartment.createMany({
                    data: input.data.departmentIds.map((departmentId) => ({
                        taskId: input.id,
                        departmentId,
                    })),
                    skipDuplicates: true,
                });
            }

            return transaction.todoTask.findUniqueOrThrow({
                where: { id: input.id },
                include: taskInclude,
            });
        });
    }

    async deleteTask(id: string): Promise<void> {
        await prisma.todoTask.delete({ where: { id } });
    }
}
