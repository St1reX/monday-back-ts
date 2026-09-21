import type { OrderContractor, Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    orderStatusScope,
} from '../constants/orders.const.js';
import { warehouseItemStatusScope } from '../../warehouse/constants/warehouse.const.js';
import type {
    CreateOrderRequest,
    GetOrdersQuery,
    PatchOrderRequest,
} from '../types/requests/orders.request.types.js';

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
    sourceWarehouseOrder: {
        select: {
            orderType: true,
        },
    },
    _count: {
        select: {
            items: true,
        },
    },
} satisfies Prisma.OrderInclude;

const orderReadyInclude = {
    department: {
        select: {
            id: true,
            slug: true,
            name: true,
        },
    },
    workflowStatus: true,
    sourceWarehouseOrder: {
        select: {
            orderType: true,
        },
    },
    items: {
        include: {
            product: {
                select: {
                    id: true,
                    skuCode: true,
                    model: true,
                },
            },
            workflowStatus: true,
            sourceWarehouseOrderItem: {
                select: {
                    warehouseOrderId: true,
                },
            },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
    palletAssignments: {
        include: {
            pallet: {
                include: {
                    workflowStatus: true,
                },
            },
        },
    },
} satisfies Prisma.OrderInclude;

const orderDxfArchiveInclude = {
    items: {
        select: {
            product: {
                select: {
                    skuCode: true,
                    dxfFiles: {
                        select: {
                            filePath: true,
                            originalName: true,
                        },
                        orderBy: { createdAt: 'asc' },
                    },
                },
            },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{
    include: typeof orderInclude;
}>;

export type OrderReadySummary = Prisma.OrderGetPayload<{
    include: typeof orderReadyInclude;
}>;

export type OrderDxfArchive = Prisma.OrderGetPayload<{
    include: typeof orderDxfArchiveInclude;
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

    async findOrderReadySummary(id: number): Promise<OrderReadySummary | null> {
        return prisma.order.findUnique({
            where: { id },
            include: orderReadyInclude,
        });
    }

    async findOrderDxfArchive(id: number): Promise<OrderDxfArchive | null> {
        return prisma.order.findUnique({
            where: { id },
            include: orderDxfArchiveInclude,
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

    async findWarehouseItemStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehouseItemStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findVisiblePallets(order: Pick<OrderReadySummary, 'id' | 'departmentId' | 'sourceWarehouseOrderId'>) {
        const filters: Prisma.PalletWhereInput[] = [
            { assignments: { some: { orderId: order.id } } },
        ];

        if (order.sourceWarehouseOrderId) {
            filters.push({
                warehouseOrderId: order.sourceWarehouseOrderId,
                ownerDepartmentId: order.departmentId,
            });
        }

        return prisma.pallet.findMany({
            where: { OR: filters },
            include: {
                workflowStatus: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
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

    async createOrder(input: CreateOrderRequest, statusId: number): Promise<OrderWithDetails> {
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

    async deleteOrderPermanently(id: number): Promise<void> {
        await prisma.order.delete({
            where: { id },
        });
    }

    async markReadyForWarehouse(input: {
        orderId: number;
        orderStatusId: number;
        warehouseItemStatusId: number | null;
        sourceWarehouseOrderItemIds: number[];
    }): Promise<OrderWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.order.update({
                where: { id: input.orderId },
                data: { statusId: input.orderStatusId },
            });

            if (input.warehouseItemStatusId && input.sourceWarehouseOrderItemIds.length > 0) {
                await transaction.warehouseOrderItem.updateMany({
                    where: { id: { in: input.sourceWarehouseOrderItemIds } },
                    data: { statusId: input.warehouseItemStatusId },
                });
            }

            return transaction.order.findUniqueOrThrow({
                where: { id: input.orderId },
                include: orderInclude,
            });
        });
    }
}
