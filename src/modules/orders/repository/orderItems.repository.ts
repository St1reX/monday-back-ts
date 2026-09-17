import type { Prisma, Product, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    laserStatusScope,
    orderItemStatusScope,
} from '../constants/orders.const.js';
import { warehouseItemStatusScope } from '../../warehouse/constants/warehouse.const.js';
import type {
    CreateOrderItemRequest,
    GetOrderItemStatusesQuery,
    PatchOrderItemRequest,
} from '../types/requests/orderItems.request.types.js';

const orderItemInclude = {
    product: {
        select: {
            id: true,
            skuCode: true,
            model: true,
            manualDimensions: true,
            assignedToId: true,
            assignedTo: {
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                },
            },
        },
    },
    laser: {
        select: {
            id: true,
            name: true,
        },
    },
    workflowStatus: true,
    laserWorkflowStatus: true,
    finishedBy: {
        select: {
            id: true,
            username: true,
        },
    },
    sourceWarehouseOrderItem: {
        select: {
            id: true,
            warehouseOrderId: true,
        },
    },
} satisfies Prisma.OrderItemInclude;

export type OrderItemWithDetails = Prisma.OrderItemGetPayload<{
    include: typeof orderItemInclude;
}>;

type PatchOrderItemData = PatchOrderItemRequest & {
    statusId?: number | null;
    laserStatusId?: number;
    cutAt?: Date | null;
    finishedAt?: Date | null;
    finishedById?: number | null;
};

export class OrderItemsRepository {
    async findItems(orderId: number): Promise<OrderItemWithDetails[]> {
        return prisma.orderItem.findMany({
            where: { orderId },
            include: orderItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findItemsByOrderIds(orderIds: number[]): Promise<OrderItemWithDetails[]> {
        if (orderIds.length === 0) return [];

        return prisma.orderItem.findMany({
            where: { orderId: { in: orderIds } },
            include: orderItemInclude,
            orderBy: [{ orderId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findItemById(orderId: number, itemId: number): Promise<OrderItemWithDetails | null> {
        return prisma.orderItem.findFirst({
            where: {
                id: itemId,
                orderId,
            },
            include: orderItemInclude,
        });
    }

    async findStatuses(query: GetOrderItemStatusesQuery): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: orderItemStatusScope,
                active: true,
                OR: query.departmentId
                    ? [{ departmentId: query.departmentId }, { departmentId: null }]
                    : [{ departmentId: null }],
            },
            orderBy: [{ departmentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findLaserStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: laserStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusByCode(code: string, departmentId: number): Promise<WorkflowStatus | null> {
        const departmentStatus = await prisma.workflowStatus.findFirst({
            where: {
                scope: orderItemStatusScope,
                code,
                active: true,
                departmentId,
            },
        });

        if (departmentStatus) return departmentStatus;

        return prisma.workflowStatus.findFirst({
            where: {
                scope: orderItemStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findLaserStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: laserStatusScope,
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

    async updateSourceWarehouseItemStatus(input: {
        sourceWarehouseOrderItemId: number;
        statusId: number;
        onlyWhenProductionReady: boolean;
    }): Promise<void> {
        await prisma.warehouseOrderItem.updateMany({
            where: {
                id: input.sourceWarehouseOrderItemId,
                ...(input.onlyWhenProductionReady
                    ? { workflowStatus: { code: 'PRODUCTION_READY' } }
                    : {}),
            },
            data: { statusId: input.statusId },
        });
    }

    async markSourceWarehouseItemAsError(
        sourceWarehouseOrderItemId: number,
        statusId: number,
    ): Promise<void> {
        await prisma.warehouseOrderItem.update({
            where: { id: sourceWarehouseOrderItemId },
            data: {
                palletId: null,
                packageId: null,
                statusId,
                errorReason: 'Pozycja usunięta z zamówienia działowego.',
            },
        });
    }

    async findOrderDepartment(orderId: number): Promise<{
        departmentId: number;
        isArchived: boolean;
        workflowStatus: { code: string } | null;
        department: { slug: string };
    } | null> {
        return prisma.order.findUnique({
            where: { id: orderId },
            select: {
                departmentId: true,
                isArchived: true,
                workflowStatus: {
                    select: {
                        code: true,
                    },
                },
                department: {
                    select: {
                        slug: true,
                    },
                },
            },
        });
    }

    async findProductById(id: number): Promise<Pick<Product, 'id' | 'departmentId'> | null> {
        return prisma.product.findUnique({
            where: { id },
            select: {
                id: true,
                departmentId: true,
            },
        });
    }

    async laserExists(id: number): Promise<boolean> {
        const laser = await prisma.laser.findFirst({
            where: {
                id,
                active: true,
            },
            select: { id: true },
        });

        return Boolean(laser);
    }

    async userExists(id: number): Promise<boolean> {
        const user = await prisma.appUser.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(user);
    }

    async createItem(
        orderId: number,
        input: CreateOrderItemRequest,
        statusId: number | null,
        laserStatusId: number,
        finishedById: number | null,
    ): Promise<OrderItemWithDetails> {
        return prisma.$transaction(async (transaction) => {
            if (input.assignedToId !== undefined) {
                await transaction.product.update({
                    where: { id: input.productId },
                    data: { assignedToId: input.assignedToId },
                });
            }

            return transaction.orderItem.create({
                data: {
                    orderId,
                    productId: input.productId,
                    laserId: input.laserId ?? null,
                    statusId,
                    laserStatusId,
                    quantity: input.quantity,
                    notes: input.notes ?? null,
                    sortOrder: input.sortOrder ?? null,
                    cutAt: input.cutAt ?? null,
                    finishedAt: input.finishedAt ?? null,
                    finishedById,
                },
                include: orderItemInclude,
            });
        });
    }

    async updateItem(orderId: number, itemId: number, input: PatchOrderItemData): Promise<OrderItemWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const item = await transaction.orderItem.update({
                where: { id: itemId, orderId },
                data: {
                    productId: input.productId,
                    laserId: input.laserId,
                    statusId: input.statusId,
                    laserStatusId: input.laserStatusId,
                    quantity: input.quantity,
                    notes: input.notes,
                    sortOrder: input.sortOrder,
                    cutAt: input.cutAt,
                    finishedAt: input.finishedAt,
                    finishedById: input.finishedById,
                },
                select: {
                    id: true,
                    productId: true,
                },
            });

            if (input.assignedToId !== undefined) {
                await transaction.product.update({
                    where: { id: item.productId },
                    data: { assignedToId: input.assignedToId },
                });
            }

            return transaction.orderItem.findUniqueOrThrow({
                where: { id: item.id },
                include: orderItemInclude,
            });
        });
    }

    async updateItemStatus(orderId: number, itemId: number, input: {
        statusId: number | null;
        laserStatusId?: number;
        cutAt?: Date;
        finishedAt: Date | null;
        finishedById: number | null;
    }): Promise<OrderItemWithDetails> {
        return prisma.orderItem.update({
            where: { id: itemId, orderId },
            data: input,
            include: orderItemInclude,
        });
    }

    async updateItemLaserStatus(orderId: number, itemId: number, input: {
        laserStatusId: number;
        cutAt?: Date;
    }): Promise<OrderItemWithDetails> {
        return prisma.orderItem.update({
            where: { id: itemId, orderId },
            data: input,
            include: orderItemInclude,
        });
    }

    async deleteItem(orderId: number, itemId: number): Promise<void> {
        await prisma.orderItem.delete({
            where: { id: itemId, orderId },
        });
    }
}
