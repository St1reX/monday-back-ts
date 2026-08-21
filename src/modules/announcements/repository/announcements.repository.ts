import type {
    Announcement,
    AnnouncementComment,
    AnnouncementReaction as PrismaAnnouncementReaction,
    AnnouncementRead,
    AppUser,
    Prisma,
} from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AnnouncementRequest } from '../types/announcements.request.types.js';

const announcementInclude = {
    author: {
        select: {
            username: true,
        },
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

export class AnnouncementsRepository {
    async findTargets() {
        return prisma.appUser.findMany({
            orderBy: { username: 'asc' },
            select: { id: true, username: true, avatar: true },
        });
    }

    async findAnnouncements(userId: number): Promise<AnnouncementWithRead[]> {
        return prisma.announcement.findMany({
            include: announcementWithReadInclude(userId),
            orderBy: { createdAt: 'desc' },
        });
    }

    async findAnnouncementById(id: number): Promise<Announcement | null> {
        return prisma.announcement.findUnique({ where: { id } });
    }

    async findUnreadAnnouncements(userId: number): Promise<AnnouncementWithAuthor[]> {
        return prisma.announcement.findMany({
            where: {
                reads: {
                    none: { userId },
                },
            },
            include: announcementInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    async createAnnouncement(input: {
        userId: number;
        data: AnnouncementRequest;
        target: string;
    }): Promise<AnnouncementWithAuthor> {
        return prisma.$transaction(async (transaction) => {
            const announcement = await transaction.announcement.create({
                data: {
                    title: input.data.title,
                    content: input.data.content,
                    target: input.target,
                    createdBy: input.userId,
                },
                include: announcementInclude,
            });

            await transaction.announcementRead.create({
                data: {
                    announcementId: announcement.id,
                    userId: input.userId,
                },
            });

            return announcement;
        });
    }

    async updateAnnouncement(input: {
        id: number;
        data: AnnouncementRequest;
        target: string;
    }): Promise<AnnouncementWithAuthor> {
        return prisma.announcement.update({
            where: { id: input.id },
            data: {
                title: input.data.title,
                content: input.data.content,
                target: input.target,
            },
            include: announcementInclude,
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

    async findStatsUsers(announcementId: number): Promise<AnnouncementStatsUser[]> {
        return prisma.appUser.findMany({
            include: {
                announcementReads: {
                    where: { announcementId },
                    select: { readAt: true },
                },
            },
            orderBy: { username: 'asc' },
        });
    }
}
