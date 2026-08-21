import type { Prisma, ProjectComment, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { projectTaskStatusScope } from '../constants/projects.const.js';
import type {
    CreateProjectTaskRequest,
    GetProjectTasksQuery,
    PatchProjectTaskRequest,
} from '../types/projects.request.types.js';

const projectTaskInclude = {
    workflowStatus: true,
    category: {
        select: {
            name: true,
            icon: true,
        },
    },
    creator: {
        select: {
            username: true,
        },
    },
    assignees: {
        include: {
            user: {
                select: {
                    username: true,
                    avatar: true,
                },
            },
        },
        orderBy: { assignedAt: 'asc' },
    },
    comments: {
        include: {
            user: {
                select: {
                    username: true,
                    avatar: true,
                },
            },
        },
        orderBy: { createdAt: 'asc' },
    },
} satisfies Prisma.ProjectTaskInclude;

export type ProjectTaskWithDetails = Prisma.ProjectTaskGetPayload<{
    include: typeof projectTaskInclude;
}>;

export type ProjectCategoryWithUser = Prisma.ProjectCategoryGetPayload<{
    include: {
        user: {
            select: {
                username: true;
            };
        };
    };
}>;

export type ProjectCommentWithUser = ProjectComment & {
    user: {
        username: string;
        avatar: string | null;
    } | null;
};

export class ProjectsRepository {
    async findUsers() {
        return prisma.appUser.findMany({
            orderBy: { username: 'asc' },
            select: { id: true, username: true, avatar: true },
        });
    }

    async findCategories(userId: number): Promise<ProjectCategoryWithUser[]> {
        return prisma.projectCategory.findMany({
            where: {
                OR: [
                    { userId: null },
                    { userId },
                ],
            },
            include: {
                user: { select: { username: true } },
            },
            orderBy: { name: 'asc' },
        });
    }

    async findStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: projectTaskStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: projectTaskStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findDefaultStatus(): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: projectTaskStatusScope,
                isDefault: true,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findTasks(input: {
        userId: number;
        canManageProjects: boolean;
        query: GetProjectTasksQuery;
        recentFrom: Date;
    }): Promise<ProjectTaskWithDetails[]> {
        return prisma.projectTask.findMany({
            where: {
                categoryId: input.query.category && input.query.category !== 'all'
                    ? input.query.category
                    : undefined,
                workflowStatus: {
                    code: input.query.status && input.query.status !== 'all'
                        ? input.query.status
                        : undefined,
                },
                AND: [
                    input.canManageProjects
                        ? {}
                        : {
                            OR: [
                                { createdBy: input.userId },
                                { assignees: { some: { userId: input.userId } } },
                            ],
                        },
                    {
                        OR: [
                            { workflowStatus: { isTerminal: false } },
                            { updatedAt: { gte: input.recentFrom } },
                        ],
                    },
                ],
            },
            include: projectTaskInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    async findTaskById(id: string): Promise<ProjectTaskWithDetails | null> {
        return prisma.projectTask.findUnique({
            where: { id },
            include: projectTaskInclude,
        });
    }

    async categoryExists(id: string): Promise<boolean> {
        const category = await prisma.projectCategory.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(category);
    }

    async userExists(id: number): Promise<boolean> {
        const user = await prisma.appUser.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(user);
    }

    async createTask(input: {
        id: string;
        userId: number;
        statusId: number;
        data: CreateProjectTaskRequest;
    }): Promise<ProjectTaskWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.projectTask.create({
                data: {
                    id: input.id,
                    title: input.data.title,
                    description: input.data.description || '',
                    categoryId: input.data.categoryId ?? null,
                    statusId: input.statusId,
                    createdBy: input.userId,
                },
            });

            await transaction.projectTaskRead.create({
                data: { taskId: input.id, userId: input.userId },
            });

            if (input.data.assignees?.length) {
                await transaction.projectAssignee.createMany({
                    data: input.data.assignees.map((assigneeId) => ({
                        taskId: input.id,
                        userId: assigneeId,
                        assignedBy: input.userId,
                    })),
                    skipDuplicates: true,
                });
            }

            return transaction.projectTask.findUniqueOrThrow({
                where: { id: input.id },
                include: projectTaskInclude,
            });
        });
    }

    async updateTask(input: {
        id: string;
        userId: number;
        data: PatchProjectTaskRequest;
        statusId?: number;
    }): Promise<ProjectTaskWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.projectTask.update({
                where: { id: input.id },
                data: {
                    title: input.data.title,
                    description: input.data.description,
                    categoryId: input.data.categoryId,
                    statusId: input.statusId,
                },
            });

            await transaction.projectTaskRead.upsert({
                where: { taskId_userId: { taskId: input.id, userId: input.userId } },
                create: { taskId: input.id, userId: input.userId },
                update: { lastReadAt: new Date() },
            });

            if (input.data.assignees !== undefined) {
                await transaction.projectAssignee.deleteMany({ where: { taskId: input.id } });
                if (input.data.assignees.length) {
                    await transaction.projectAssignee.createMany({
                        data: input.data.assignees.map((assigneeId) => ({
                            taskId: input.id,
                            userId: assigneeId,
                            assignedBy: input.userId,
                        })),
                        skipDuplicates: true,
                    });
                }
            }

            return transaction.projectTask.findUniqueOrThrow({
                where: { id: input.id },
                include: projectTaskInclude,
            });
        });
    }

    async deleteTask(id: string): Promise<void> {
        await prisma.projectTask.delete({ where: { id } });
    }

    async createComment(input: {
        taskId: string;
        userId: number;
        comment: string;
        image: string | null;
    }): Promise<ProjectCommentWithUser> {
        return prisma.$transaction(async (transaction) => {
            const comment = await transaction.projectComment.create({
                data: input,
                include: {
                    user: {
                        select: {
                            username: true,
                            avatar: true,
                        },
                    },
                },
            });

            await transaction.projectTaskRead.upsert({
                where: { taskId_userId: { taskId: input.taskId, userId: input.userId } },
                create: { taskId: input.taskId, userId: input.userId },
                update: { lastReadAt: new Date() },
            });

            return comment;
        });
    }

    async findComments(taskId: string): Promise<ProjectCommentWithUser[]> {
        return prisma.projectComment.findMany({
            where: { taskId },
            include: {
                user: {
                    select: {
                        username: true,
                        avatar: true,
                    },
                },
            },
            orderBy: { createdAt: 'asc' },
        });
    }

    async findCommentById(id: number): Promise<ProjectComment | null> {
        return prisma.projectComment.findUnique({ where: { id } });
    }

    async deleteComment(id: number): Promise<void> {
        await prisma.projectComment.delete({ where: { id } });
    }

    async assignUser(input: { taskId: string; userId: number; assignedBy: number }): Promise<void> {
        await prisma.projectAssignee.upsert({
            where: { taskId_userId: { taskId: input.taskId, userId: input.userId } },
            create: input,
            update: {},
        });
    }

    async unassignUser(taskId: string, userId: number): Promise<void> {
        await prisma.projectAssignee.deleteMany({
            where: { taskId, userId },
        });
    }

    async markTaskAsRead(taskId: string, userId: number): Promise<void> {
        await prisma.projectTaskRead.upsert({
            where: { taskId_userId: { taskId, userId } },
            create: { taskId, userId },
            update: { lastReadAt: new Date() },
        });
    }

    async findUnreadCounts(taskIds: string[], userId: number): Promise<Record<string, number>> {
        if (taskIds.length === 0) return {};

        const reads = await prisma.projectTaskRead.findMany({
            where: { userId, taskId: { in: taskIds } },
            select: { taskId: true, lastReadAt: true },
        });
        const readMap = new Map(reads.map((read) => [read.taskId, read.lastReadAt]));
        const unreadCounts: Record<string, number> = {};

        await Promise.all(taskIds.map(async (taskId) => {
            const count = await prisma.projectComment.count({
                where: {
                    taskId,
                    userId: { not: userId },
                    createdAt: { gt: readMap.get(taskId) || new Date(0) },
                },
            });

            if (count > 0) unreadCounts[taskId] = count;
        }));

        return unreadCounts;
    }
}
