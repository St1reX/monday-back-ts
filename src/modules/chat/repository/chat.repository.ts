import type {
    ChatGroupMessage,
    ChatOrderMessage,
    ChatPrivateMessage,
    Prisma,
} from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    ChatOrdersQuery,
    CreateChatGroupRequest,
    PatchChatGroupRequest,
} from '../types/requests/chat.request.types.js';
import { chatOrderTypes } from '../constants/chat.const.js';

const chatUserSelect = {
    id: true,
    username: true,
    department: true,
    avatar: true,
} satisfies Prisma.AppUserSelect;

const privateMessageInclude = {
    sender: {
        select: {
            username: true,
        },
    },
    recipient: {
        select: {
            username: true,
        },
    },
} satisfies Prisma.ChatPrivateMessageInclude;

const groupInclude = {
    createdBy: {
        select: {
            username: true,
        },
    },
    members: {
        include: {
            user: {
                select: chatUserSelect,
            },
        },
        orderBy: { addedAt: 'asc' },
    },
} satisfies Prisma.ChatGroupInclude;

const groupMessageInclude = {
    user: {
        select: {
            username: true,
        },
    },
} satisfies Prisma.ChatGroupMessageInclude;

const orderMessageInclude = {
    user: {
        select: chatUserSelect,
    },
    deletedBy: {
        select: {
            username: true,
        },
    },
    reads: {
        include: {
            user: {
                select: {
                    username: true,
                },
            },
        },
        orderBy: { readAt: 'asc' },
    },
} satisfies Prisma.ChatOrderMessageInclude;

export type ChatUser = Prisma.AppUserGetPayload<{
    select: typeof chatUserSelect;
}>;

export type ChatPrivateMessageWithUsers = Prisma.ChatPrivateMessageGetPayload<{
    include: typeof privateMessageInclude;
}>;

export type ChatGroupWithDetails = Prisma.ChatGroupGetPayload<{
    include: typeof groupInclude;
}>;

export type ChatGroupMessageWithUser = Prisma.ChatGroupMessageGetPayload<{
    include: typeof groupMessageInclude;
}>;

export type ChatOrderMessageWithDetails = Prisma.ChatOrderMessageGetPayload<{
    include: typeof orderMessageInclude;
}>;

export class ChatRepository {
    async findUsers(): Promise<ChatUser[]> {
        return prisma.appUser.findMany({
            orderBy: { username: 'asc' },
            select: chatUserSelect,
        });
    }

    async findUserById(id: number): Promise<ChatUser | null> {
        return prisma.appUser.findUnique({
            where: { id },
            select: chatUserSelect,
        });
    }

    async countUsersByIds(ids: number[]): Promise<number> {
        if (ids.length === 0) return 0;

        return prisma.appUser.count({
            where: { id: { in: ids } },
        });
    }

    async findPrivateMessages(input: {
        userId: number;
        partnerId: number;
        limit: number;
    }): Promise<ChatPrivateMessageWithUsers[]> {
        const messages = await prisma.chatPrivateMessage.findMany({
            where: {
                OR: [
                    { senderId: input.userId, recipientId: input.partnerId },
                    { senderId: input.partnerId, recipientId: input.userId },
                ],
            },
            include: privateMessageInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: input.limit,
        });

        return messages.reverse();
    }

    async createPrivateMessage(input: {
        senderId: number;
        recipientId: number;
        text: string;
    }): Promise<ChatPrivateMessageWithUsers> {
        return prisma.$transaction(async (transaction) => {
            const message = await transaction.chatPrivateMessage.create({
                data: input,
            });

            await transaction.chatPrivateMessageRead.create({
                data: {
                    messageId: message.id,
                    userId: input.senderId,
                },
            });

            return transaction.chatPrivateMessage.findUniqueOrThrow({
                where: { id: message.id },
                include: privateMessageInclude,
            });
        });
    }

    async markPrivateConversationRead(input: {
        userId: number;
        partnerId: number;
    }): Promise<void> {
        const messages = await prisma.chatPrivateMessage.findMany({
            where: {
                senderId: input.partnerId,
                recipientId: input.userId,
                reads: {
                    none: { userId: input.userId },
                },
            },
            select: { id: true },
        });

        if (messages.length === 0) return;

        await prisma.chatPrivateMessageRead.createMany({
            data: messages.map((message) => ({
                messageId: message.id,
                userId: input.userId,
            })),
            skipDuplicates: true,
        });
    }

    async findUnreadPrivateMessages(userId: number): Promise<(ChatPrivateMessage & {
        sender: { username: string };
    })[]> {
        return prisma.chatPrivateMessage.findMany({
            where: {
                recipientId: userId,
                reads: {
                    none: { userId },
                },
            },
            include: {
                sender: {
                    select: { username: true },
                },
            },
        });
    }

    async findGroups(input: {
        userId: number;
        canManageChat: boolean;
    }): Promise<ChatGroupWithDetails[]> {
        return prisma.chatGroup.findMany({
            where: input.canManageChat
                ? undefined
                : { members: { some: { userId: input.userId } } },
            include: groupInclude,
            orderBy: { createdAt: 'asc' },
        });
    }

    async findGroupById(id: string): Promise<ChatGroupWithDetails | null> {
        return prisma.chatGroup.findUnique({
            where: { id },
            include: groupInclude,
        });
    }

    async createGroup(input: {
        id: string;
        createdById: number;
        data: CreateChatGroupRequest;
    }): Promise<ChatGroupWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.chatGroup.create({
                data: {
                    id: input.id,
                    name: input.data.name,
                    createdById: input.createdById,
                },
            });

            await transaction.chatGroupMember.createMany({
                data: input.data.memberIds.map((userId) => ({
                    groupId: input.id,
                    userId,
                })),
                skipDuplicates: true,
            });

            return transaction.chatGroup.findUniqueOrThrow({
                where: { id: input.id },
                include: groupInclude,
            });
        });
    }

    async updateGroup(id: string, data: PatchChatGroupRequest): Promise<ChatGroupWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.chatGroup.update({
                where: { id },
                data: { name: data.name },
            });

            await transaction.chatGroupMember.deleteMany({
                where: { groupId: id },
            });

            await transaction.chatGroupMember.createMany({
                data: data.memberIds.map((userId) => ({
                    groupId: id,
                    userId,
                })),
                skipDuplicates: true,
            });

            return transaction.chatGroup.findUniqueOrThrow({
                where: { id },
                include: groupInclude,
            });
        });
    }

    async deleteGroup(id: string): Promise<void> {
        await prisma.chatGroup.delete({ where: { id } });
    }

    async userIsGroupMember(groupId: string, userId: number): Promise<boolean> {
        const membership = await prisma.chatGroupMember.findUnique({
            where: { groupId_userId: { groupId, userId } },
            select: { userId: true },
        });

        return Boolean(membership);
    }

    async findGroupMessages(input: {
        groupId: string;
        limit: number;
    }): Promise<ChatGroupMessageWithUser[]> {
        const messages = await prisma.chatGroupMessage.findMany({
            where: { groupId: input.groupId },
            include: groupMessageInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: input.limit,
        });

        return messages.reverse();
    }

    async createGroupMessage(input: {
        groupId: string;
        userId: number;
        text: string;
    }): Promise<ChatGroupMessageWithUser> {
        return prisma.$transaction(async (transaction) => {
            const message = await transaction.chatGroupMessage.create({
                data: input,
            });

            await transaction.chatGroupMessageRead.create({
                data: {
                    messageId: message.id,
                    userId: input.userId,
                },
            });

            return transaction.chatGroupMessage.findUniqueOrThrow({
                where: { id: message.id },
                include: groupMessageInclude,
            });
        });
    }

    async markGroupRead(groupId: string, userId: number): Promise<void> {
        const messages = await prisma.chatGroupMessage.findMany({
            where: {
                groupId,
                userId: { not: userId },
                reads: {
                    none: { userId },
                },
            },
            select: { id: true },
        });

        if (messages.length === 0) return;

        await prisma.chatGroupMessageRead.createMany({
            data: messages.map((message) => ({
                messageId: message.id,
                userId,
            })),
            skipDuplicates: true,
        });
    }

    async findUnreadGroupMessages(userId: number): Promise<Pick<ChatGroupMessage, 'groupId'>[]> {
        const groups = await prisma.chatGroup.findMany({
            where: { members: { some: { userId } } },
            select: { id: true },
        });
        const groupIds = groups.map((group) => group.id);
        if (groupIds.length === 0) return [];

        return prisma.chatGroupMessage.findMany({
            where: {
                groupId: { in: groupIds },
                userId: { not: userId },
                reads: {
                    none: { userId },
                },
            },
            select: { groupId: true },
        });
    }

    async deleteGroupMessages(groupId: string): Promise<void> {
        await prisma.chatGroupMessage.deleteMany({ where: { groupId } });
    }

    async departmentExists(slug: string): Promise<boolean> {
        const department = await prisma.department.findUnique({
            where: { slug },
            select: { id: true },
        });

        return Boolean(department);
    }

    async findChatOrders(query: ChatOrdersQuery) {
        if (query.type === chatOrderTypes.orders) {
            return prisma.order.findMany({
                where: {
                    isArchived: false,
                    type: 'standard',
                    department: { slug: query.department },
                },
                select: {
                    id: true,
                    name: true,
                    company: true,
                    department: { select: { slug: true } },
                },
                orderBy: { updatedAt: 'desc' },
                take: 50,
            });
        }

        return prisma.brakiShortage.findMany({
            where: {
                isArchived: false,
                department: { slug: query.department },
            },
            include: {
                department: { select: { slug: true } },
                product: { select: { model: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 50,
        });
    }

    async findStandardOrderDepartmentSlug(orderId: string): Promise<string | null> {
        const id = Number(orderId);
        if (!Number.isSafeInteger(id) || id <= 0) return null;

        const order = await prisma.order.findFirst({
            where: {
                id,
                type: 'standard',
            },
            select: {
                department: {
                    select: { slug: true },
                },
            },
        });

        return order?.department.slug || null;
    }

    async findOrderMessages(input: {
        orderId: string;
        limit: number;
    }): Promise<ChatOrderMessageWithDetails[]> {
        const messages = await prisma.chatOrderMessage.findMany({
            where: { orderId: input.orderId },
            include: orderMessageInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: input.limit,
        });

        return messages.reverse();
    }

    async findOrderMessage(input: {
        orderId: string;
        messageId: number;
    }): Promise<ChatOrderMessageWithDetails | null> {
        return prisma.chatOrderMessage.findFirst({
            where: {
                id: input.messageId,
                orderId: input.orderId,
            },
            include: orderMessageInclude,
        });
    }

    async createOrderMessage(input: {
        orderId: string;
        userId: number;
        text: string;
    }): Promise<ChatOrderMessageWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const message = await transaction.chatOrderMessage.create({
                data: input,
            });

            await transaction.chatOrderMessageRead.create({
                data: {
                    messageId: message.id,
                    userId: input.userId,
                },
            });

            return transaction.chatOrderMessage.findUniqueOrThrow({
                where: { id: message.id },
                include: orderMessageInclude,
            });
        });
    }

    async markOrderRead(orderId: string, userId: number): Promise<void> {
        const messages = await prisma.chatOrderMessage.findMany({
            where: {
                orderId,
                deletedAt: null,
                userId: { not: userId },
                reads: {
                    none: { userId },
                },
            },
            select: { id: true },
        });

        if (messages.length === 0) return;

        await prisma.chatOrderMessageRead.createMany({
            data: messages.map((message) => ({
                messageId: message.id,
                userId,
            })),
            skipDuplicates: true,
        });
    }

    async softDeleteOrderMessage(input: {
        orderId: string;
        messageId: number;
        deletedById: number;
    }): Promise<ChatOrderMessageWithDetails> {
        await prisma.chatOrderMessage.updateMany({
            where: {
                id: input.messageId,
                orderId: input.orderId,
            },
            data: {
                deletedAt: new Date(),
                deletedById: input.deletedById,
            },
        });

        return prisma.chatOrderMessage.findUniqueOrThrow({
            where: { id: input.messageId },
            include: orderMessageInclude,
        });
    }

    async findUnreadOrderMessages(userId: number): Promise<Pick<ChatOrderMessage, 'orderId'>[]> {
        return prisma.chatOrderMessage.findMany({
            where: {
                deletedAt: null,
                userId: { not: userId },
                reads: {
                    none: { userId },
                },
            },
            select: { orderId: true },
        });
    }
}
