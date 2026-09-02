import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { allDepartments } from '../../../shared/constants/departments.js';
import type { AppUser } from '../../../types/appUser.types.js';
import type { NotificationRequest } from '../types/notifications.request.types.js';

const notificationInclude = {
    department: {
        select: {
            id: true,
            slug: true,
            name: true,
        },
    },
    module: {
        select: {
            id: true,
            slug: true,
            name: true,
        },
    },
} satisfies Prisma.NotificationInclude;

const notificationWithReadInclude = (userId: number) => ({
    ...notificationInclude,
    reads: {
        where: { userId },
        select: {
            readAt: true,
        },
    },
}) satisfies Prisma.NotificationInclude;

export type NotificationWithScope = Prisma.NotificationGetPayload<{
    include: typeof notificationInclude;
}>;

export type NotificationWithRead = NotificationWithScope & {
    reads: { readAt: Date | null }[];
};

function activeNotificationsWhere(): Prisma.NotificationWhereInput {
    return {
        OR: [
            { expiresAt: null },
            { expiresAt: { gt: new Date() } },
        ],
    };
}

function visibleNotificationsWhere(user: AppUser): Prisma.NotificationWhereInput {
    if (user.department === allDepartments) return {};

    const hasAllDepartmentsAccess = user.access.departments.some(
        (access) => access.departmentSlug === allDepartments,
    );
    const departmentIds = [...new Set(user.access.departments.map((access) => access.departmentId))];
    const moduleIds = [...new Set(user.access.modules.map((access) => access.moduleId))];
    const globalModuleIds = user.access.modules
        .filter((access) => access.departmentId === null)
        .map((access) => access.moduleId);
    const scopedModuleAccessWhere = user.access.modules
        .filter((access) => access.departmentId !== null)
        .map((access) => ({
            departmentId: access.departmentId,
            moduleId: access.moduleId,
        }));

    return {
        OR: [
            { departmentId: null, moduleId: null },
            hasAllDepartmentsAccess
                ? { moduleId: null }
                : { departmentId: { in: departmentIds }, moduleId: null },
            { departmentId: null, moduleId: { in: moduleIds } },
            { moduleId: { in: globalModuleIds } },
            ...scopedModuleAccessWhere,
        ],
    };
}

function toNotificationData(data: NotificationRequest): Prisma.NotificationUncheckedCreateInput {
    return {
        departmentId: data.departmentId,
        moduleId: data.moduleId,
        title: data.title,
        message: data.message,
        link: data.link,
        type: data.type,
        expiresAt: data.expiresAt,
    };
}

export class NotificationsRepository {
    async findNotifications(user: AppUser): Promise<NotificationWithRead[]> {
        return prisma.notification.findMany({
            where: {
                AND: [
                    activeNotificationsWhere(),
                    visibleNotificationsWhere(user),
                ],
            },
            include: notificationWithReadInclude(user.id),
            orderBy: { createdAt: 'desc' },
        });
    }

    async findUnreadNotifications(user: AppUser): Promise<NotificationWithScope[]> {
        return prisma.notification.findMany({
            where: {
                AND: [
                    activeNotificationsWhere(),
                    visibleNotificationsWhere(user),
                    {
                        OR: [
                            { reads: { none: { userId: user.id } } },
                            { reads: { some: { userId: user.id, readAt: null } } },
                        ],
                    },
                ],
            },
            include: notificationInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    async findNotificationById(id: number): Promise<NotificationWithScope | null> {
        return prisma.notification.findUnique({
            where: { id },
            include: notificationInclude,
        });
    }

    async findVisibleNotificationById(input: {
        id: number;
        user: AppUser;
    }): Promise<NotificationWithScope | null> {
        return prisma.notification.findFirst({
            where: {
                AND: [
                    { id: input.id },
                    activeNotificationsWhere(),
                    visibleNotificationsWhere(input.user),
                ],
            },
            include: notificationInclude,
        });
    }

    async createNotification(data: NotificationRequest): Promise<NotificationWithScope> {
        return prisma.notification.create({
            data: toNotificationData(data),
            include: notificationInclude,
        });
    }

    async updateNotification(
        id: number,
        data: Partial<NotificationRequest>,
    ): Promise<NotificationWithScope> {
        return prisma.notification.update({
            where: { id },
            data,
            include: notificationInclude,
        });
    }

    async deleteNotification(id: number): Promise<void> {
        await prisma.notification.delete({ where: { id } });
    }

    async markAsRead(notificationId: number, userId: number): Promise<void> {
        await prisma.notificationRead.upsert({
            where: {
                notificationId_userId: { notificationId, userId },
            },
            create: {
                notificationId,
                userId,
                readAt: new Date(),
            },
            update: {
                readAt: new Date(),
            },
        });
    }

    async markManyAsRead(notificationIds: number[], userId: number): Promise<void> {
        await prisma.$transaction(
            notificationIds.map((notificationId) =>
                prisma.notificationRead.upsert({
                    where: {
                        notificationId_userId: { notificationId, userId },
                    },
                    create: {
                        notificationId,
                        userId,
                        readAt: new Date(),
                    },
                    update: {
                        readAt: new Date(),
                    },
                }),
            ),
        );
    }

    async countDepartmentsByIds(ids: number[]): Promise<number> {
        if (ids.length === 0) return 0;

        return prisma.department.count({ where: { id: { in: ids } } });
    }

    async countModulesByIds(ids: number[]): Promise<number> {
        if (ids.length === 0) return 0;

        return prisma.appModule.count({ where: { id: { in: ids } } });
    }
}
