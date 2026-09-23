import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { NotificationTypeValue } from '../constants/notifications.const.js';

const notificationInclude = { notification: true } satisfies Prisma.NotificationAssignmentInclude;

export type NotificationAssignmentWithNotification = Prisma.NotificationAssignmentGetPayload<{
    include: typeof notificationInclude;
}>;

export class NotificationsRepository {
    async findUnreadForUser(userId: number): Promise<NotificationAssignmentWithNotification[]> {
        return prisma.notificationAssignment.findMany({
            where: {
                userId,
                readAt: null,
                notification: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
            },
            include: notificationInclude,
            orderBy: { notification: { createdAt: 'desc' } },
        });
    }

    async create(input: { userIds: number[]; title: string; message: string; link?: string | null; type?: NotificationTypeValue; expiresAt?: Date | null }): Promise<void> {
        if (!input.userIds.length) return;

        await prisma.notification.create({
            data: {
                title: input.title,
                message: input.message,
                link: input.link ?? null,
                type: input.type ?? 'info',
                expiresAt: input.expiresAt ?? null,
                assignments: { create: input.userIds.map((userId) => ({ userId })) },
            },
        });
    }

    async findUserIdsWithDepartmentAccess(departmentId: number): Promise<number[]> {
        const accesses = await prisma.userDepartmentAccess.findMany({ where: { departmentId }, select: { userId: true } });
        return accesses.map((access) => access.userId);
    }

    async findUserIdsWithDepartmentAccesses(departmentIds: number[]): Promise<number[]> {
        if (!departmentIds.length) return [];

        const accesses = await prisma.userDepartmentAccess.findMany({
            where: { departmentId: { in: departmentIds } },
            select: { userId: true },
        });
        return accesses.map((access) => access.userId);
    }

    async findUserIdsWithModuleAccess(moduleSlug: string): Promise<number[]> {
        const accesses = await prisma.userModuleAccess.findMany({ where: { module: { slug: moduleSlug } }, select: { userId: true } });
        return accesses.map((access) => access.userId);
    }

    async markAsRead(notificationId: number, userId: number): Promise<boolean> {
        const result = await prisma.notificationAssignment.updateMany({
            where: { notificationId, userId, readAt: null },
            data: { readAt: new Date() },
        });
        return result.count > 0;
    }

    async markAllAsRead(userId: number): Promise<number> {
        const result = await prisma.notificationAssignment.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
        return result.count;
    }
}
