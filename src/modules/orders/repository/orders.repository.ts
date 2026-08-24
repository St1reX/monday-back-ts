import type { OrderContractor, Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { orderStatusScope } from '../constants/orders.const.js';
import type {
    CreateOrderRequest,
    GetOrdersQuery,
    PatchOrderRequest,
} from '../types/orders.request.types.js';

const orderInclude = {
    department: {
        select: {
            id: true,
            slug: true,
            name: true,
            shortcut: true,
        },
    },
    contractor: true,
    workflowStatus: true,
    _count: {
        select: {
            items: true,
        },
    },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{
    include: typeof orderInclude;
}>;

type PatchOrderData = PatchOrderRequest & {
    statusId?: number | null;
};

export class OrdersRepository {
    async findOrders(query: GetOrdersQuery): Promise<OrderWithDetails[]> {
        return prisma.order.findMany({
            where: {
                departmentId: query.departmentId,
                contractorId: query.contractorId,
                type: query.type,
                isArchived: query.isArchived,
                workflowStatus: query.status
                    ? {
                        scope: orderStatusScope,
                        code: query.status,
                    }
                    : undefined,
            },
            include: orderInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
    }

    async findOrderById(id: number): Promise<OrderWithDetails | null> {
        return prisma.order.findUnique({
            where: { id },
            include: orderInclude,
        });
    }

    async findStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: orderStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: orderStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async departmentExists(id: number): Promise<boolean> {
        const department = await prisma.department.findFirst({
            where: {
                id,
                active: 1,
            },
            select: { id: true },
        });

        return Boolean(department);
    }

    async contractorExists(id: number): Promise<boolean> {
        const contractor = await prisma.orderContractor.findFirst({
            where: {
                id,
                active: true,
            },
            select: { id: true },
        });

        return Boolean(contractor);
    }

    async findContractors(): Promise<OrderContractor[]> {
        return prisma.orderContractor.findMany({
            where: { active: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    async createOrder(input: CreateOrderRequest, statusId: number, createdBy: string | null): Promise<OrderWithDetails> {
        return prisma.order.create({
            data: {
                departmentId: input.departmentId,
                contractorId: input.contractorId ?? null,
                statusId,
                type: input.type || undefined,
                name: input.name ?? null,
                company: input.company ?? null,
                dateFrom: input.dateFrom ?? null,
                dateTo: input.dateTo ?? null,
                notes: input.notes ?? null,
                createdBy,
            },
            include: orderInclude,
        });
    }

    async updateOrder(id: number, input: PatchOrderData): Promise<OrderWithDetails> {
        return prisma.order.update({
            where: { id },
            data: {
                departmentId: input.departmentId,
                contractorId: input.contractorId,
                statusId: input.statusId,
                type: input.type,
                name: input.name,
                company: input.company,
                dateFrom: input.dateFrom,
                dateTo: input.dateTo,
                notes: input.notes,
            },
            include: orderInclude,
        });
    }

    async archiveOrder(id: number, statusId: number | null): Promise<OrderWithDetails> {
        return prisma.order.update({
            where: { id },
            data: {
                isArchived: true,
                statusId: statusId ?? undefined,
            },
            include: orderInclude,
        });
    }
}
