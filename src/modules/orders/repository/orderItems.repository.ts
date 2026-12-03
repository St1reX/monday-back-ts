import { type Prisma, type WorkflowStatus, MachineType } from '@prisma/client';

import { prisma } from '../../../config/prisma.js';
import { laserStatusScope, orderItemStatusScope } from '../constants/orders.const.js';
import {
    warehouseItemStatusCodes,
    warehouseItemStatusScope,
} from '../../warehouse/constants/warehouse.const.js';
import type {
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
            thumbnailPath: true,
            imagePath: true,
            weightKg: true,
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
    assignedTo: {
        select: {
            id: true,
            username: true,
            avatar: true,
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
                departmentId: query.departmentId,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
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
                    ? { workflowStatus: { code: warehouseItemStatusCodes.productionReady } }
                    : {}),
            },
            data: { statusId: input.statusId },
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

    async findActiveMachine(id: number) {
        return prisma.machine.findFirst({
            where: { id, active: true, type: { in: [MachineType.LASER, MachineType.GUILLOTINE] } },
            select: { id: true, type: true },
        });
    }

    async assignMachineToUnassignedItems(orderId: number, machineId: number): Promise<Array<{ id: number }>> {
        return prisma.orderItem.updateManyAndReturn({
            where: { orderId, laserId: null },
            data: { laserId: machineId },
            select: { id: true },
        });
    }

    async laserExists(id: number): Promise<boolean> {
        const laser = await prisma.machine.findFirst({
            where: {
                id,
                type: MachineType.LASER,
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

    async updateItem(orderId: number, itemId: number, input: PatchOrderItemData): Promise<OrderItemWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const item = await transaction.orderItem.update({
                where: { id: itemId, orderId },
                data: {
                    laserId: input.laserId,
                    statusId: input.statusId,
                    laserStatusId: input.laserStatusId,
                    assignedToId: input.assignedToId,
                    notes: input.notes,
                    cutAt: input.cutAt,
                    finishedAt: input.finishedAt,
                    finishedById: input.finishedById,
                },
                select: {
                    id: true,
                    productId: true,
                },
            });

            if (input.manualDimensions !== undefined) {
                await transaction.product.update({
                    where: { id: item.productId },
                    data: {
                        manualDimensions: input.manualDimensions,
                    },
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

}
