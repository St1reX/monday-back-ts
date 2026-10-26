import type { Prisma, TicketMessage, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { ticketStatusScope } from '../constants/tickets.const.js';
import type { CreateTicketRequest } from '../types/requests/tickets.request.types.js';

const ticketInclude = {
    department: {
        select: {
            id: true,
            slug: true,
            name: true,
            shortcut: true,
            color: true,
        },
    },
    workflowStatus: true,
    creator: {
        select: {
            username: true,
        },
    },
    messages: {
        include: {
            user: {
                select: {
                    username: true,
                },
            },
        },
        orderBy: { createdAt: 'asc' },
    },
} satisfies Prisma.TicketInclude;

export type TicketWithDetails = Prisma.TicketGetPayload<{
    include: typeof ticketInclude;
}>;

export type TicketMessageWithUser = TicketMessage & {
    user: {
        username: string;
    } | null;
};

export class TicketsRepository {
    async findTickets(input: {
        userId: number;
        canManageTickets: boolean;
    }): Promise<TicketWithDetails[]> {
        return prisma.ticket.findMany({
            where: input.canManageTickets
                ? undefined
                : { createdBy: input.userId },
            include: ticketInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    async findTicketById(id: string): Promise<TicketWithDetails | null> {
        return prisma.ticket.findUnique({
            where: { id },
            include: ticketInclude,
        });
    }

    async findStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: ticketStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: ticketStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findDefaultStatus(): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: ticketStatusScope,
                isDefault: true,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async departmentExists(id: number): Promise<boolean> {
        const department = await prisma.department.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(department);
    }

    async createTicket(input: {
        id: string;
        userId: number;
        statusId: number;
        data: CreateTicketRequest;
        isAdminMessage: boolean;
    }): Promise<TicketWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.ticket.create({
                data: {
                    id: input.id,
                    title: input.data.title,
                    departmentId: input.data.departmentId ?? null,
                    statusId: input.statusId,
                    createdBy: input.userId,
                },
            });

            await transaction.ticketMessage.create({
                data: {
                    ticketId: input.id,
                    userId: input.userId,
                    text: input.data.description,
                    isAdmin: input.isAdminMessage,
                },
            });

            return transaction.ticket.findUniqueOrThrow({
                where: { id: input.id },
                include: ticketInclude,
            });
        });
    }

    async addMessage(input: {
        ticketId: string;
        userId: number;
        text: string;
        isAdmin: boolean;
        nextStatusId?: number;
    }): Promise<TicketMessageWithUser> {
        return prisma.$transaction(async (transaction) => {
            const message = await transaction.ticketMessage.create({
                data: {
                    ticketId: input.ticketId,
                    userId: input.userId,
                    text: input.text,
                    isAdmin: input.isAdmin,
                },
                include: {
                    user: {
                        select: {
                            username: true,
                        },
                    },
                },
            });

            if (input.nextStatusId) {
                await transaction.ticket.update({
                    where: { id: input.ticketId },
                    data: { statusId: input.nextStatusId },
                });
            }

            return message;
        });
    }

    async updateTicketStatus(id: string, status: WorkflowStatus): Promise<TicketWithDetails> {
        return prisma.ticket.update({
            where: { id },
            data: {
                statusId: status.id,
                closedAt: status.isTerminal ? new Date() : null,
            },
            include: ticketInclude,
        });
    }

    async deleteTicket(id: string): Promise<void> {
        await prisma.ticket.delete({
            where: { id },
        });
    }
}
