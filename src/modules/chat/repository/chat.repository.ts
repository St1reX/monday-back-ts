import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';

const orderMessageInclude = {
    user: { select: { id: true, username: true, department: true, avatar: true } },
    deletedBy: { select: { username: true } },
    reads: {
        include: { user: { select: { username: true } } },
        orderBy: { readAt: 'asc' },
    },
} satisfies Prisma.ChatOrderMessageInclude;

export type ChatOrderMessageWithDetails = Prisma.ChatOrderMessageGetPayload<{
    include: typeof orderMessageInclude;
}>;

export class ChatRepository {
    async findStandardOrder(orderId: string): Promise<{ id: number; departmentSlug: string } | null> {
        const id = Number(orderId);
        if (!Number.isSafeInteger(id) || id <= 0) return null;

        const order = await prisma.order.findFirst({
            where: { id, type: 'standard' },
            select: { id: true, department: { select: { slug: true } } },
        });

        return order ? { id: order.id, departmentSlug: order.department.slug } : null;
    }

    async findOrderMessages(input: { orderId: number; limit: number }): Promise<ChatOrderMessageWithDetails[]> {
        const messages = await prisma.chatOrderMessage.findMany({
            where: { orderId: input.orderId },
            include: orderMessageInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: input.limit,
        });

        return messages.reverse();
    }

    async findOrderMessage(input: { orderId: number; messageId: number }): Promise<ChatOrderMessageWithDetails | null> {
        return prisma.chatOrderMessage.findFirst({
            where: { id: input.messageId, orderId: input.orderId },
            include: orderMessageInclude,
        });
    }

    async createOrderMessage(input: { orderId: number; userId: number; text: string }): Promise<ChatOrderMessageWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const message = await transaction.chatOrderMessage.create({ data: input });
            await transaction.chatOrderMessageRead.create({
                data: { messageId: message.id, userId: input.userId },
            });

            return transaction.chatOrderMessage.findUniqueOrThrow({
                where: { id: message.id },
                include: orderMessageInclude,
            });
        });
    }

    async markOrderRead(orderId: number, userId: number): Promise<void> {
        const messages = await prisma.chatOrderMessage.findMany({
            where: { orderId, deletedAt: null, userId: { not: userId }, reads: { none: { userId } } },
            select: { id: true },
        });
        if (messages.length === 0) return;

        await prisma.chatOrderMessageRead.createMany({
            data: messages.map((message) => ({ messageId: message.id, userId })),
            skipDuplicates: true,
        });
    }

    async softDeleteOrderMessage(input: {
        orderId: number;
        messageId: number;
        deletedById: number;
    }): Promise<ChatOrderMessageWithDetails> {
        await prisma.chatOrderMessage.updateMany({
            where: { id: input.messageId, orderId: input.orderId },
            data: { deletedAt: new Date(), deletedById: input.deletedById },
        });

        return prisma.chatOrderMessage.findUniqueOrThrow({
            where: { id: input.messageId },
            include: orderMessageInclude,
        });
    }

    async countOrderMessages(departmentSlugs: string[], unreadForUserId?: number): Promise<Record<string, number>> {
        const counts = await prisma.chatOrderMessage.groupBy({
            by: ['orderId'],
            where: {
                deletedAt: null,
                ...(unreadForUserId === undefined ? {} : {
                    userId: { not: unreadForUserId },
                    reads: { none: { userId: unreadForUserId } },
                }),
                order: {
                    department: {
                        slug: { in: departmentSlugs },
                    },
                },
            },
            _count: { _all: true },
        });

        return Object.fromEntries(counts.map(({ orderId, _count }) => [orderId, _count._all]));
    }
}
