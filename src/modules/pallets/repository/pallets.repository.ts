import type { Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { warehouseItemStatusScope } from '../../warehouse/constants/warehouse.const.js';
import { palletStatusScope } from '../constants/pallets.const.js';
import type { CreatePalletRequest, PatchPalletRequest } from '../types/pallets.request.types.js';

const palletItemProductSelect = {
    id: true,
    skuCode: true,
    model: true,
    weightKg: true,
} satisfies Prisma.ProductSelect;

const orderPalletItemInclude = {
    workflowStatus: true,
    product: {
        select: palletItemProductSelect,
    },
} satisfies Prisma.OrderItemInclude;

const warehousePalletItemInclude = {
    workflowStatus: true,
    product: {
        select: palletItemProductSelect,
    },
} satisfies Prisma.WarehouseOrderItemInclude;

const palletInclude = {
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
    assignments: {
        include: {
            assignedBy: {
                select: {
                    id: true,
                    username: true,
                },
            },
        },
        orderBy: { assignedAt: 'asc' },
    },
    items: {
        include: orderPalletItemInclude,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
    warehouseItems: {
        include: warehousePalletItemInclude,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
} satisfies Prisma.PalletInclude;

export type PalletWithDetails = Prisma.PalletGetPayload<{
    include: typeof palletInclude;
}> & {
    availableItems?: PalletOrderItem[] | PalletWarehouseItem[];
};

export type PalletOrderItem = Prisma.OrderItemGetPayload<{
    include: typeof orderPalletItemInclude;
}>;

export type PalletWarehouseItem = Prisma.WarehouseOrderItemGetPayload<{
    include: typeof warehousePalletItemInclude;
}>;

export type OrderPalletContext = {
    id: number;
    departmentId: number;
    sourceWarehouseOrderId: number | null;
};

export type WarehousePalletContext = {
    id: number;
    orderType: string;
    noPallets: boolean;
};

type PatchPalletData = PatchPalletRequest & {
    statusId?: number;
    ready?: boolean;
    readyForTransportAt?: Date | null;
    pickedUpAt?: Date | null;
    pickedUpById?: number | null;
    deliveredAt?: Date | null;
    deliveredById?: number | null;
    finishedAt?: Date | null;
};

export class PalletsRepository {
    async findOrderContext(orderId: number): Promise<OrderPalletContext | null> {
        return prisma.order.findUnique({
            where: { id: orderId },
            select: {
                id: true,
                departmentId: true,
                sourceWarehouseOrderId: true,
            },
        });
    }

    async findWarehouseContext(orderId: number): Promise<WarehousePalletContext | null> {
        return prisma.warehouseOrder.findUnique({
            where: { id: orderId },
            select: {
                id: true,
                orderType: true,
                noPallets: true,
            },
        });
    }

    async findPalletsForOrder(order: OrderPalletContext): Promise<PalletWithDetails[]> {
        const pallets = await prisma.pallet.findMany({
            where: this.orderVisiblePalletWhere(order),
            include: palletInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        const availableItems = await this.findOrderItems(order.id);

        return pallets.map((pallet) => ({ ...pallet, availableItems }));
    }

    async findPalletsForWarehouseOrder(orderId: number): Promise<PalletWithDetails[]> {
        const pallets = await prisma.pallet.findMany({
            where: { warehouseOrderId: orderId },
            include: palletInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        const availableItems = await this.findWarehouseItems(orderId);

        return pallets.map((pallet) => ({ ...pallet, availableItems }));
    }

    async findPalletForOrder(order: OrderPalletContext, palletId: number): Promise<PalletWithDetails | null> {
        const pallet = await prisma.pallet.findFirst({
            where: {
                id: palletId,
                ...this.orderVisiblePalletWhere(order),
            },
            include: palletInclude,
        });

        if (!pallet) return null;

        return { ...pallet, availableItems: await this.findOrderItems(order.id) };
    }

    async findPalletForWarehouseOrder(orderId: number, palletId: number): Promise<PalletWithDetails | null> {
        const pallet = await prisma.pallet.findFirst({
            where: {
                id: palletId,
                warehouseOrderId: orderId,
            },
            include: palletInclude,
        });

        if (!pallet) return null;

        return { ...pallet, availableItems: await this.findWarehouseItems(orderId) };
    }

    async findPalletByNameForOrder(order: OrderPalletContext, name: string): Promise<{ id: number } | null> {
        return prisma.pallet.findFirst({
            where: {
                name,
                ...this.orderVisiblePalletWhere(order),
            },
            select: { id: true },
        });
    }

    async findPalletByNameForWarehouseOrder(orderId: number, name: string): Promise<{ id: number } | null> {
        return prisma.pallet.findFirst({
            where: {
                warehouseOrderId: orderId,
                name,
            },
            select: { id: true },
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

    async createOrderPallet(
        order: OrderPalletContext,
        data: CreatePalletRequest,
        statusId: number,
        assignedById: number,
    ): Promise<PalletWithDetails> {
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
                include: palletInclude,
            });
        });
    }

    async createWarehousePallet(
        orderId: number,
        data: CreatePalletRequest,
        statusId: number,
        ownerUserId: number | null,
    ): Promise<PalletWithDetails> {
        const pallet = await prisma.pallet.create({
            data: {
                warehouseOrderId: orderId,
                ownerUserId,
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
            select: { id: true },
        });

        return prisma.pallet.findUniqueOrThrow({
            where: { id: pallet.id },
            include: palletInclude,
        });
    }

    async updatePallet(palletId: number, data: PatchPalletData): Promise<PalletWithDetails> {
        return prisma.pallet.update({
            where: { id: palletId },
            data,
            include: palletInclude,
        });
    }

    async deletePallet(palletId: number): Promise<void> {
        await prisma.pallet.delete({
            where: { id: palletId },
        });
    }

    async unassignOrderPallet(orderId: number, palletId: number): Promise<void> {
        await prisma.palletOrderAssignment.deleteMany({
            where: {
                orderId,
                palletId,
            },
        });
    }

    async assignOrderItemToPallet(orderId: number, itemId: number, palletId: number | null): Promise<void> {
        await prisma.orderItem.update({
            where: { id: itemId, orderId },
            data: { palletId },
        });
    }

    async findOrderItem(orderId: number, itemId: number): Promise<PalletOrderItem | null> {
        return prisma.orderItem.findFirst({
            where: {
                id: itemId,
                orderId,
            },
            include: orderPalletItemInclude,
        });
    }

    async findWarehouseItem(orderId: number, itemId: number): Promise<PalletWarehouseItem | null> {
        return prisma.warehouseOrderItem.findFirst({
            where: {
                id: itemId,
                warehouseOrderId: orderId,
            },
            include: warehousePalletItemInclude,
        });
    }

    async addWarehouseItemToPallet(input: {
        itemId: number;
        palletId: number;
        collectedStatusId: number;
    }): Promise<PalletWarehouseItem> {
        return prisma.warehouseOrderItem.update({
            where: { id: input.itemId },
            data: {
                palletId: input.palletId,
                packageId: null,
                statusId: input.collectedStatusId,
                errorReason: null,
            },
            include: warehousePalletItemInclude,
        });
    }

    async removeWarehouseItemFromPallet(input: {
        itemId: number;
        notCollectedStatusId: number;
    }): Promise<PalletWarehouseItem> {
        return prisma.warehouseOrderItem.update({
            where: { id: input.itemId },
            data: {
                palletId: null,
                statusId: input.notCollectedStatusId,
                errorReason: null,
            },
            include: warehousePalletItemInclude,
        });
    }

    private async findOrderItems(orderId: number): Promise<PalletOrderItem[]> {
        return prisma.orderItem.findMany({
            where: { orderId },
            include: orderPalletItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    private async findWarehouseItems(orderId: number): Promise<PalletWarehouseItem[]> {
        return prisma.warehouseOrderItem.findMany({
            where: { warehouseOrderId: orderId },
            include: warehousePalletItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    private orderVisiblePalletWhere(order: OrderPalletContext): Prisma.PalletWhereInput {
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
