import type { Pallet, Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { palletStatusScope } from '../constants/orders.const.js';
import type {
    CreateOrderPalletRequest,
    PatchOrderPalletRequest,
} from '../types/orderPallets.request.types.js';

const orderPalletInclude = {
    ownerUser: {
        select: {
            id: true,
            username: true,
        },
    },
    pickedUpBy: {
        select: {
            id: true,
            username: true,
        },
    },
    deliveredBy: {
        select: {
            id: true,
            username: true,
        },
    },
    workflowStatus: true,
} satisfies Prisma.PalletInclude;

export type OrderPalletWithDetails = Prisma.PalletGetPayload<{
    include: typeof orderPalletInclude;
}>;

export type OrderPalletScope = {
    id: number;
    departmentId: number;
    sourceWarehouseOrderId: number | null;
};

type PatchPalletData = PatchOrderPalletRequest & {
    statusId?: number;
    ready?: boolean;
    readyForTransportAt?: Date | null;
    finishedAt?: Date | null;
};

export class OrderPalletsRepository {
    async findOrderScope(orderId: number): Promise<OrderPalletScope | null> {
        return prisma.order.findUnique({
            where: { id: orderId },
            select: {
                id: true,
                departmentId: true,
                sourceWarehouseOrderId: true,
            },
        });
    }

    async findPallets(order: OrderPalletScope): Promise<OrderPalletWithDetails[]> {
        return prisma.pallet.findMany({
            where: this.visiblePalletWhere(order),
            include: orderPalletInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findPalletById(order: OrderPalletScope, palletId: number): Promise<OrderPalletWithDetails | null> {
        return prisma.pallet.findFirst({
            where: {
                id: palletId,
                ...this.visiblePalletWhere(order),
            },
            include: orderPalletInclude,
        });
    }

    async findOwnPalletById(order: OrderPalletScope, palletId: number): Promise<OrderPalletWithDetails | null> {
        return prisma.pallet.findFirst({
            where: {
                id: palletId,
                ownerDepartmentId: order.departmentId,
                warehouseOrderId: order.sourceWarehouseOrderId,
            },
            include: orderPalletInclude,
        });
    }

    async findPalletByName(order: OrderPalletScope, name: string): Promise<OrderPalletWithDetails | null> {
        return prisma.pallet.findFirst({
            where: {
                name,
                ...this.visiblePalletWhere(order),
            },
            include: orderPalletInclude,
        });
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: palletStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async createPallet(
        order: OrderPalletScope,
        data: CreateOrderPalletRequest,
        statusId: number,
        assignedById: number,
    ): Promise<OrderPalletWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const pallet = await transaction.pallet.create({
                data: {
                    warehouseOrderId: order.sourceWarehouseOrderId,
                    ownerDepartmentId: order.departmentId,
                    ownerUserId: assignedById,
                    statusId,
                    name: data.name,
                    type: data.type ?? null,
                    weight: data.weight ?? null,
                    extraWeight: data.extraWeight ?? null,
                    manualWeightKg: data.manualWeightKg ?? null,
                    ready: false,
                    finishedAt: null,
                    sortOrder: data.sortOrder ?? null,
                },
            });

            await transaction.palletOrderAssignment.create({
                data: {
                    palletId: pallet.id,
                    orderId: order.id,
                    assignedById,
                },
            });

            return transaction.pallet.findUniqueOrThrow({
                where: { id: pallet.id },
                include: orderPalletInclude,
            });
        });
    }

    async updatePallet(palletId: number, data: PatchPalletData): Promise<OrderPalletWithDetails> {
        return prisma.pallet.update({
            where: { id: palletId },
            data,
            include: orderPalletInclude,
        });
    }

    async deleteOwnPallet(palletId: number): Promise<void> {
        await prisma.pallet.delete({
            where: { id: palletId },
        });
    }

    async unassignPallet(orderId: number, palletId: number): Promise<void> {
        await prisma.palletOrderAssignment.deleteMany({
            where: {
                orderId,
                palletId,
            },
        });
    }

    async assignItemToPallet(orderId: number, itemId: number, palletId: number | null): Promise<void> {
        await prisma.orderItem.update({
            where: { id: itemId, orderId },
            data: { palletId },
        });
    }

    async itemExists(orderId: number, itemId: number): Promise<boolean> {
        const item = await prisma.orderItem.findFirst({
            where: {
                id: itemId,
                orderId,
            },
            select: { id: true },
        });

        return Boolean(item);
    }

    private visiblePalletWhere(order: OrderPalletScope): Prisma.PalletWhereInput {
        const filters: Prisma.PalletWhereInput[] = [
            { assignments: { some: { orderId: order.id } } },
        ];

        if (order.sourceWarehouseOrderId) {
            filters.push({
                warehouseOrderId: order.sourceWarehouseOrderId,
                ownerDepartmentId: order.departmentId,
            });
        }

        return { OR: filters };
    }
}
