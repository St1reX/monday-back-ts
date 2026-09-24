import type {
    AnnouncementComment,
    AnnouncementReaction as PrismaAnnouncementReaction,
    AnnouncementRead,
    AppUser,
    Prisma,
} from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AnnouncementRequest } from '../types/requests/announcements.request.types.js';

const announcementInclude = {
    author: {
        select: {
            username: true,
        },
    },
    targets: {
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
} satisfies Prisma.AnnouncementInclude;

const announcementWithReadInclude = (userId: number) => ({
    ...announcementInclude,
    reads: {
        where: { userId },
        select: { userId: true },
    },
}) satisfies Prisma.AnnouncementInclude;

const announcementCommentInclude = {
    user: {
        select: {
            username: true,
        },
    },
} satisfies Prisma.AnnouncementCommentInclude;

export type AnnouncementWithAuthor = Prisma.AnnouncementGetPayload<{
    include: typeof announcementInclude;
}>;

export type AnnouncementWithRead = AnnouncementWithAuthor & {
    reads: { userId: number }[];
};

export type AnnouncementCommentWithUser = Prisma.AnnouncementCommentGetPayload<{
    include: typeof announcementCommentInclude;
}>;

export type AnnouncementStatsUser = AppUser & {
    announcementReads: Pick<AnnouncementRead, 'readAt'>[];
};

function visibleAnnouncementsWhere(input: {
    userId: number;
    canManageAnnouncements: boolean;
}): Prisma.AnnouncementWhereInput {
    if (input.canManageAnnouncements) {
        return {
            OR: [
                { createdBy: { not: null } },
                { targets: { some: { userId: input.userId } } },
            ],
        };
    }

    return {
        OR: [
            { targets: { none: {} } },
            { targets: { some: { userId: input.userId } } },
        ],
    };
}

export class AnnouncementsRepository {
    async findTargets() {
        return prisma.appUser.findMany({
            orderBy: { username: 'asc' },
            select: { id: true, username: true, avatar: true },
        });
    }

    async findAnnouncements(input: {
        userId: number;
        canManageAnnouncements: boolean;
    }): Promise<AnnouncementWithRead[]> {
        return prisma.announcement.findMany({
            where: visibleAnnouncementsWhere(input),
            include: announcementWithReadInclude(input.userId),
            orderBy: { createdAt: 'desc' },
        });
    }

    async findAnnouncementById(id: number): Promise<AnnouncementWithAuthor | null> {
        return prisma.announcement.findUnique({
            where: { id },
            include: announcementInclude,
        });
    }

    async findVisibleAnnouncementById(input: {
        id: number;
        userId: number;
        canManageAnnouncements: boolean;
    }): Promise<AnnouncementWithAuthor | null> {
        return prisma.announcement.findFirst({
            where: {
                id: input.id,
                ...visibleAnnouncementsWhere(input),
            },
            include: announcementInclude,
        });
    }

    async findUnreadAnnouncements(input: {
        userId: number;
        canManageAnnouncements: boolean;
    }): Promise<AnnouncementWithAuthor[]> {
        return prisma.announcement.findMany({
            where: {
                reads: {
                    none: { userId: input.userId },
                },
                ...visibleAnnouncementsWhere(input),
            },
            include: announcementInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    async createAnnouncement(input: {
        userId: number;
        data: AnnouncementRequest;
    }): Promise<AnnouncementWithAuthor> {
        return prisma.$transaction(async (transaction) => {
            const announcement = await transaction.announcement.create({
                data: {
                    title: input.data.title,
                    content: input.data.content,
                    createdBy: input.userId,
                },
            });

            await transaction.announcementRead.create({
                data: {
                    announcementId: announcement.id,
                    userId: input.userId,
                },
            });

            if (input.data.targetUserIds.length > 0) {
                await transaction.announcementTarget.createMany({
                    data: input.data.targetUserIds.map((userId) => ({
                        announcementId: announcement.id,
                        userId,
                    })),
                    skipDuplicates: true,
                });
            }

            return transaction.announcement.findUniqueOrThrow({
                where: { id: announcement.id },
                include: announcementInclude,
            });
        });
    }

    async findAnnouncementRecipientIds(input: {
        targetUserIds: number[];
        excludeUserId: number;
    }): Promise<number[]> {
        if (input.targetUserIds.length > 0) {
            return input.targetUserIds.filter((userId) => userId !== input.excludeUserId);
        }

        const users = await prisma.appUser.findMany({
            where: { id: { not: input.excludeUserId } },
            select: { id: true },
        });

        return users.map((user) => user.id);
    }

    async updateAnnouncement(input: {
        id: number;
        data: AnnouncementRequest;
    }): Promise<AnnouncementWithAuthor> {
        return prisma.$transaction(async (transaction) => {
            await transaction.announcement.update({
                where: { id: input.id },
                data: {
                    title: input.data.title,
                    content: input.data.content,
                },
            });

            await transaction.announcementTarget.deleteMany({
                where: { announcementId: input.id },
            });

            if (input.data.targetUserIds.length > 0) {
                await transaction.announcementTarget.createMany({
                    data: input.data.targetUserIds.map((userId) => ({
                        announcementId: input.id,
                        userId,
                    })),
                    skipDuplicates: true,
                });
            }

            return transaction.announcement.findUniqueOrThrow({
                where: { id: input.id },
                include: announcementInclude,
            });
        });
    }

    async countUsersByIds(ids: number[]): Promise<number> {
        if (ids.length === 0) return 0;

        return prisma.appUser.count({
            where: { id: { in: ids } },
        });
    }

    async deleteAnnouncement(id: number): Promise<void> {
        await prisma.announcement.delete({ where: { id } });
    }

    async markAsRead(announcementId: number, userId: number): Promise<void> {
        await prisma.announcementRead.upsert({
            where: {
                announcementId_userId: { announcementId, userId },
            },
            create: { announcementId, userId },
            update: { readAt: new Date() },
        });
    }

    async markManyAsRead(announcementIds: number[], userId: number): Promise<void> {
        await prisma.$transaction(
            announcementIds.map((announcementId) =>
                prisma.announcementRead.upsert({
                    where: {
                        announcementId_userId: { announcementId, userId },
                    },
                    create: { announcementId, userId },
                    update: { readAt: new Date() },
                }),
            ),
        );
    }

    async findComments(): Promise<AnnouncementCommentWithUser[]> {
        return prisma.announcementComment.findMany({
            include: announcementCommentInclude,
            orderBy: { createdAt: 'asc' },
        });
    }

    async findCommentById(id: number): Promise<AnnouncementComment | null> {
        return prisma.announcementComment.findUnique({ where: { id } });
    }

    async createComment(input: {
        announcementId: number;
        userId: number;
        comment: string;
        parentCommentId: number | null;
    }): Promise<AnnouncementCommentWithUser> {
        return prisma.announcementComment.create({
            data: input,
            include: announcementCommentInclude,
        });
    }

    async findUserReactions(userId: number): Promise<Pick<PrismaAnnouncementReaction, 'announcementId' | 'reaction'>[]> {
        return prisma.announcementReaction.findMany({
            where: { userId },
            select: { announcementId: true, reaction: true },
        });
    }

    async findReaction(input: {
        announcementId: number;
        userId: number;
    }): Promise<Pick<PrismaAnnouncementReaction, 'reaction'> | null> {
        return prisma.announcementReaction.findUnique({
            where: {
                announcementId_userId: input,
            },
            select: { reaction: true },
        });
    }

    async saveReaction(input: {
        announcementId: number;
        userId: number;
        reaction: string;
    }): Promise<void> {
        await prisma.announcementReaction.upsert({
            where: {
                announcementId_userId: {
                    announcementId: input.announcementId,
                    userId: input.userId,
                },
            },
            create: input,
            update: {
                reaction: input.reaction,
                createdAt: new Date(),
            },
        });
    }

    async deleteReaction(input: { announcementId: number; userId: number }): Promise<void> {
        await prisma.announcementReaction.delete({
            where: {
                announcementId_userId: input,
            },
        });
    }

    async countReactions(announcementId?: number) {
        return prisma.announcementReaction.groupBy({
            by: ['announcementId', 'reaction'],
            where: announcementId ? { announcementId } : undefined,
            _count: { reaction: true },
        });
    }

    async findStatsUsers(input: {
        announcementId: number;
        targetUserIds: number[];
    }): Promise<AnnouncementStatsUser[]> {
        return prisma.appUser.findMany({
            where: input.targetUserIds.length > 0
                ? { id: { in: input.targetUserIds } }
                : undefined,
            include: {
                announcementReads: {
                    where: { announcementId: input.announcementId },
                    select: { readAt: true },
                },
            },
            orderBy: { username: 'asc' },
        });
    }
}
