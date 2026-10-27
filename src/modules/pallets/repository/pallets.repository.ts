import type { Prisma, WarehouseOrderType, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    warehouseItemStatusScope,
    warehouseOrderAllocationLockNamespace,
    warehouseOrderStatusCodes,
    warehouseOrderStatusScope,
} from '../../warehouse/constants/warehouse.const.js';
import { palletStatusCodes, palletStatusScope } from '../constants/pallets.const.js';
import type {
    CreateOrderPalletRequest,
    CreatePalletRequest,
    PatchPalletRequest,
} from '../types/requests/pallets.request.types.js';

const palletItemProductSelect = {
    id: true,
    skuCode: true,
    model: true,
    weightKg: true,
} satisfies Prisma.ProductSelect;

const orderPalletItemInclude = {
    workflowStatus: true,
    order: {
        select: {
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
        },
    },
    product: {
        select: palletItemProductSelect,
    },
} satisfies Prisma.OrderItemInclude;

const orderPalletItemWithPalletInclude = {
    ...orderPalletItemInclude,
    pallet: {
        include: {
            workflowStatus: true,
        },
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

export type PalletOrderItemWithPallet = Prisma.OrderItemGetPayload<{
    include: typeof orderPalletItemWithPalletInclude;
}>;

export type PalletWarehouseItem = Prisma.WarehouseOrderItemGetPayload<{
    include: typeof warehousePalletItemInclude;
}>;

export type OrderPalletContext = {
    id: number;
    departmentId: number;
    department: {
        slug: string;
        shortcut: string | null;
    };
    sourceWarehouseOrderId: number | null;
    isArchived: boolean;
    workflowStatus: {
        code: string;
    } | null;
    sourceWarehouseOrder: {
        orderType: WarehouseOrderType;
        workflowStatus: {
            code: string;
        };
    } | null;
};

export type WarehousePalletContext = {
    id: number;
    statusId: number;
    orderType: WarehouseOrderType;
    noPallets: boolean;
    readyAt: Date | null;
    workflowStatus: WorkflowStatus;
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
    async findDepartmentUsers(departmentId: number): Promise<Array<{ id: number; username: string }>> {
        return prisma.appUser.findMany({
            where: {
                departmentAccesses: {
                    some: { departmentId },
                },
            },
            select: {
                id: true,
                username: true,
            },
            orderBy: { username: 'asc' },
        });
    }

    async findOrderContext(orderId: number): Promise<OrderPalletContext | null> {
        return prisma.order.findUnique({
            where: { id: orderId },
            select: {
                id: true,
                departmentId: true,
                department: { select: { slug: true, shortcut: true } },
                sourceWarehouseOrderId: true,
                isArchived: true,
                workflowStatus: {
                    select: {
                        code: true,
                    },
                },
                sourceWarehouseOrder: {
                    select: {
                        orderType: true,
                        workflowStatus: {
                            select: {
                                code: true,
                            },
                        },
                    },
                },
            },
        });
    }

    async findWarehouseContext(orderId: number): Promise<WarehousePalletContext | null> {
        return prisma.warehouseOrder.findUnique({
            where: { id: orderId },
            select: {
                id: true,
                statusId: true,
                orderType: true,
                noPallets: true,
                readyAt: true,
                workflowStatus: true,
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
        const warehouseOrder = await this.findWarehouseContext(orderId);
        const isInProduction =
            warehouseOrder?.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages;
        const unassignedItems = isInProduction ? null : await this.findUnassignedWarehouseItems(orderId);

        return Promise.all(pallets.map(async (pallet) => ({
            ...pallet,
            availableItems: isInProduction
                ? await this.findUnassignedWarehouseItemsForPalletAssignments(orderId, pallet.assignments.map((assignment) => assignment.orderId))
                : unassignedItems!,
        })));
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

    async findImportablePalletsForOrder(order: OrderPalletContext): Promise<PalletWithDetails[]> {
        if (!order.sourceWarehouseOrderId) return [];

        const pallets = await prisma.pallet.findMany({
            where: this.importablePalletWhere(order),
            include: palletInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        const availableItems = await this.findOrderItems(order.id);

        return pallets.map((pallet) => ({ ...pallet, availableItems }));
    }

    async findImportablePalletForOrder(order: OrderPalletContext, palletId: number): Promise<PalletWithDetails | null> {
        if (!order.sourceWarehouseOrderId) return null;

        const pallet = await prisma.pallet.findFirst({
            where: {
                id: palletId,
                ...this.importablePalletWhere(order),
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

        const warehouseOrder = await this.findWarehouseContext(orderId);
        const availableItems = warehouseOrder?.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages
            ? await this.findUnassignedWarehouseItemsForPalletAssignments(
                orderId,
                pallet.assignments.map((assignment) => assignment.orderId),
            )
            : await this.findUnassignedWarehouseItems(orderId);

        return { ...pallet, availableItems };
    }

    async warehouseOrderHasDepartmentOrder(orderId: number, departmentOrderId: number): Promise<boolean> {
        const departmentOrder = await prisma.order.findFirst({
            where: {
                id: departmentOrderId,
                sourceWarehouseOrderId: orderId,
                isArchived: false,
            },
            select: { id: true },
        });

        return Boolean(departmentOrder);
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

    async findWarehouseOrderStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehouseOrderStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async createOrderPallet(
        order: OrderPalletContext,
        data: CreateOrderPalletRequest,
        statusId: number,
        assignedById: number,
    ): Promise<PalletWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${warehouseOrderAllocationLockNamespace}, ${order.sourceWarehouseOrderId ?? -order.id})`;

            const existingPallets = await transaction.pallet.findMany({
                where: {
                    warehouseOrderId: order.sourceWarehouseOrderId,
                    ownerDepartmentId: order.departmentId,
                },
                select: { name: true },
            });
            const pallet = await transaction.pallet.create({
                data: {
                    warehouseOrderId: order.sourceWarehouseOrderId,
                    ownerDepartmentId: order.departmentId,
                    ownerUserId: data.ownerUserId,
                    statusId,
                    name: getNextPalletName(
                        order.department.shortcut || order.department.slug.toUpperCase(),
                        existingPallets.map((pallet) => pallet.name),
                    ),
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
        const pallet = await prisma.$transaction(async (transaction) => {
            await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${warehouseOrderAllocationLockNamespace}, ${orderId})`;

            const existingPallets = await transaction.pallet.findMany({
                where: { warehouseOrderId: orderId },
                select: { name: true },
            });

            return transaction.pallet.create({
                data: {
                    warehouseOrderId: orderId,
                    ownerUserId,
                    statusId,
                    name: getNextPalletName('M', existingPallets.map((pallet) => pallet.name)),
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

    async finalizeWarehousePalletsTransport(input: {
        orderId: number;
        weights: Array<{ palletId: number; manualWeightKg: number }>;
        waitingForTransportStatusId: number;
    }) {
        return prisma.$transaction(async (transaction) => {
            const pallets = await transaction.pallet.findMany({
                where: { warehouseOrderId: input.orderId },
                select: { id: true, name: true },
            });
            const palletsById = new Map(pallets.map((pallet) => [pallet.id, pallet]));
            const now = new Date();

            for (const weight of input.weights) {
                const pallet = palletsById.get(weight.palletId);

                if (!pallet) continue;

                await transaction.pallet.update({
                    where: { id: pallet.id },
                    data: {
                        manualWeightKg: weight.manualWeightKg,
                    },
                });
            }

            return transaction.warehouseOrder.update({
                where: { id: input.orderId },
                data: {
                    statusId: input.waitingForTransportStatusId,
                    readyAt: now,
                },
                include: {
                    creator: {
                        select: {
                            id: true,
                            username: true,
                        },
                    },
                    workflowStatus: true,
                    items: {
                        include: {
                            workflowStatus: true,
                            product: {
                                select: {
                                    id: true,
                                    skuCode: true,
                                    model: true,
                                    warehousePosition: true,
                                    department: {
                                        select: {
                                            id: true,
                                            slug: true,
                                            name: true,
                                        },
                                    },
                                },
                            },
                            pallet: { select: { id: true, name: true } },
                            package: { select: { id: true, name: true } },
                        },
                        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                    },
                    _count: {
                        select: {
                            pallets: true,
                            packages: true,
                            departmentOrders: {
                                where: { isArchived: false },
                            },
                        },
                    },
                },
            });
        });
    }

    async finalizeWarehouseNoPalletsTransport(input: {
        orderId: number;
        weights: number[];
        initialPalletStatusId: number;
        waitingForTransportStatusId: number;
    }) {
        return prisma.$transaction(async (transaction) => {
            const now = new Date();

            await transaction.warehouseOrderItem.updateMany({
                where: { warehouseOrderId: input.orderId },
                data: { palletId: null },
            });
            await transaction.orderItem.updateMany({
                where: { order: { sourceWarehouseOrderId: input.orderId } },
                data: { palletId: null },
            });
            const pallets = await transaction.pallet.findMany({
                where: { warehouseOrderId: input.orderId },
                select: { id: true },
            });
            await transaction.palletOrderAssignment.deleteMany({
                where: { palletId: { in: pallets.map((pallet) => pallet.id) } },
            });
            await transaction.pallet.deleteMany({
                where: { warehouseOrderId: input.orderId },
            });

            const createdPallets = [];

            for (let index = 0; index < input.weights.length; index += 1) {
                const pallet = await transaction.pallet.create({
                    data: {
                        warehouseOrderId: input.orderId,
                        name: `M${String(index + 1).padStart(2, '0')}`,
                        manualWeightKg: input.weights[index],
                        sortOrder: index,
                        statusId: input.initialPalletStatusId,
                        ready: false,
                    },
                    select: { id: true },
                });

                createdPallets.push(pallet);
            }

            await transaction.warehouseOrderItem.updateMany({
                where: { warehouseOrderId: input.orderId },
                data: { palletId: createdPallets[0]!.id },
            });

            return transaction.warehouseOrder.update({
                where: { id: input.orderId },
                data: {
                    statusId: input.waitingForTransportStatusId,
                    readyAt: now,
                },
                include: {
                    creator: {
                        select: {
                            id: true,
                            username: true,
                        },
                    },
                    workflowStatus: true,
                    items: {
                        include: {
                            workflowStatus: true,
                            product: {
                                select: {
                                    id: true,
                                    skuCode: true,
                                    model: true,
                                    warehousePosition: true,
                                    department: {
                                        select: {
                                            id: true,
                                            slug: true,
                                            name: true,
                                        },
                                    },
                                },
                            },
                            pallet: { select: { id: true, name: true } },
                            package: { select: { id: true, name: true } },
                        },
                        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                    },
                    _count: {
                        select: {
                            pallets: true,
                            packages: true,
                            departmentOrders: {
                                where: { isArchived: false },
                            },
                        },
                    },
                },
            });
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

    async hasOrderItemsOnPallet(orderId: number, palletId: number): Promise<boolean> {
        const item = await prisma.orderItem.findFirst({
            where: {
                orderId,
                palletId,
            },
            select: { id: true },
        });

        return Boolean(item);
    }

    async assignOrderItemToPallet(orderId: number, itemId: number, palletId: number | null): Promise<void> {
        await prisma.orderItem.update({
            where: { id: itemId, orderId },
            data: { palletId },
        });
    }

    async setOrderPalletItems(orderId: number, palletId: number, itemIds: number[]): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            await transaction.orderItem.updateMany({
                where: {
                    orderId,
                    palletId,
                    id: { notIn: itemIds },
                },
                data: { palletId: null },
            });

            if (itemIds.length === 0) return;

            await transaction.orderItem.updateMany({
                where: {
                    orderId,
                    id: { in: itemIds },
                },
                data: { palletId },
            });
        });
    }

    async assignPalletToOrder(orderId: number, palletId: number, assignedById: number): Promise<void> {
        await prisma.palletOrderAssignment.upsert({
            where: {
                palletId_orderId: {
                    palletId,
                    orderId,
                },
            },
            create: {
                palletId,
                orderId,
                assignedById,
            },
            update: {
                assignedById,
                assignedAt: new Date(),
            },
        });
    }

    async isPalletAssignedToOrder(orderId: number, palletId: number): Promise<boolean> {
        const assignment = await prisma.palletOrderAssignment.findUnique({
            where: {
                palletId_orderId: {
                    palletId,
                    orderId,
                },
            },
            select: { palletId: true },
        });

        return Boolean(assignment);
    }

    async findOrderItemsByIds(orderId: number, itemIds: number[]): Promise<PalletOrderItemWithPallet[]> {
        if (itemIds.length === 0) return [];

        return prisma.orderItem.findMany({
            where: {
                id: { in: itemIds },
                orderId,
            },
            include: orderPalletItemWithPalletInclude,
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

    async findDepartmentOrderItem(
        warehouseOrderId: number,
        departmentOrderIds: number[],
        itemWhere: Pick<Prisma.OrderItemWhereInput, 'id' | 'sourceWarehouseOrderItemId'>,
    ): Promise<PalletOrderItemWithPallet | null> {
        if (departmentOrderIds.length === 0) return null;

        return prisma.orderItem.findFirst({
            where: {
                orderId: { in: departmentOrderIds },
                sourceWarehouseOrderItem: { warehouseOrderId },
                ...itemWhere,
            },
            include: orderPalletItemWithPalletInclude,
        });
    }

    async addWarehouseItemToPallet(input: {
        itemId: number;
        palletId: number;
        collectedStatusId?: number;
    }): Promise<PalletWarehouseItem> {
        return prisma.$transaction(async (transaction) => {
            const item = await transaction.warehouseOrderItem.findUniqueOrThrow({
                where: { id: input.itemId },
                select: {
                    warehouseOrderId: true,
                    productId: true,
                    quantity: true,
                    statusId: true,
                },
            });
            const targetStatusId = input.collectedStatusId ?? item.statusId;
            const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                where: {
                    warehouseOrderId: item.warehouseOrderId,
                    productId: item.productId,
                    statusId: targetStatusId,
                    palletId: input.palletId,
                    packageId: null,
                    id: { not: input.itemId },
                },
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            });

            if (mergeTarget) {
                await transaction.warehouseOrderItem.update({
                    where: { id: mergeTarget.id },
                    data: { quantity: mergeTarget.quantity + item.quantity },
                });
                await transaction.warehouseOrderItem.delete({ where: { id: input.itemId } });

                return transaction.warehouseOrderItem.findUniqueOrThrow({
                    where: { id: mergeTarget.id },
                    include: warehousePalletItemInclude,
                });
            }

            return transaction.warehouseOrderItem.update({
                where: { id: input.itemId },
                data: {
                    palletId: input.palletId,
                    packageId: null,
                    statusId: input.collectedStatusId,
                    errorReason: input.collectedStatusId ? null : undefined,
                },
                include: warehousePalletItemInclude,
            });
        });
    }

    async removeWarehouseItemFromPallet(input: {
        itemId: number;
        notCollectedStatusId?: number;
    }): Promise<PalletWarehouseItem> {
        return prisma.$transaction(async (transaction) => {
            const item = await transaction.warehouseOrderItem.findUniqueOrThrow({
                where: { id: input.itemId },
                select: {
                    warehouseOrderId: true,
                    productId: true,
                    quantity: true,
                    statusId: true,
                },
            });
            const targetStatusId = input.notCollectedStatusId ?? item.statusId;
            const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                where: {
                    warehouseOrderId: item.warehouseOrderId,
                    productId: item.productId,
                    statusId: targetStatusId,
                    palletId: null,
                    packageId: null,
                    id: { not: input.itemId },
                },
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            });

            if (mergeTarget) {
                await transaction.warehouseOrderItem.update({
                    where: { id: mergeTarget.id },
                    data: { quantity: mergeTarget.quantity + item.quantity },
                });
                await transaction.warehouseOrderItem.delete({ where: { id: input.itemId } });

                return transaction.warehouseOrderItem.findUniqueOrThrow({
                    where: { id: mergeTarget.id },
                    include: warehousePalletItemInclude,
                });
            }

            return transaction.warehouseOrderItem.update({
                where: { id: input.itemId },
                data: {
                    palletId: null,
                    packageId: null,
                    statusId: input.notCollectedStatusId,
                    errorReason: input.notCollectedStatusId ? null : undefined,
                },
                include: warehousePalletItemInclude,
            });
        });
    }

    private async findOrderItems(orderId: number): Promise<PalletOrderItem[]> {
        return prisma.orderItem.findMany({
            where: {
                orderId,
                OR: [
                    { palletId: null },
                    {
                        pallet: {
                            workflowStatus: {
                                code: palletStatusCodes.inProgress,
                            },
                        },
                    },
                ],
            },
            include: orderPalletItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    private async findUnassignedWarehouseItems(orderId: number): Promise<PalletWarehouseItem[]> {
        return prisma.warehouseOrderItem.findMany({
            where: {
                warehouseOrderId: orderId,
                palletId: null,
                departmentOrderItems: { none: { palletId: { not: null } } },
            },
            include: warehousePalletItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    private async findUnassignedWarehouseItemsForPalletAssignments(
        orderId: number,
        departmentOrderIds: number[],
    ): Promise<PalletWarehouseItem[]> {
        if (departmentOrderIds.length === 0) return [];

        return prisma.warehouseOrderItem.findMany({
            where: {
                warehouseOrderId: orderId,
                palletId: null,
                departmentOrderItems: {
                    some: { orderId: { in: departmentOrderIds } },
                    none: { palletId: { not: null } },
                },
            },
            include: warehousePalletItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    private orderVisiblePalletWhere(order: OrderPalletContext): Prisma.PalletWhereInput {
        return { assignments: { some: { orderId: order.id } } };
    }

    private importablePalletWhere(order: OrderPalletContext): Prisma.PalletWhereInput {
        return {
            warehouseOrderId: order.sourceWarehouseOrderId,
            workflowStatus: {
                code: palletStatusCodes.inProgress,
            },
            assignments: {
                none: {
                    orderId: order.id,
                },
            },
            OR: [
                { ownerDepartmentId: null },
                { ownerDepartmentId: { not: order.departmentId } },
            ],
        };
    }
}

function getNextPalletName(prefix: string, existingNames: string[]): string {
    const normalizedPrefix = prefix.trim().toUpperCase();
    const namePattern = new RegExp(`^${escapeRegExp(normalizedPrefix)}(\\d+)$`, 'i');
    const largestNumber = existingNames.reduce((largest, name) => {
        const match = namePattern.exec(name);
        return match?.[1] ? Math.max(largest, Number.parseInt(match[1], 10)) : largest;
    }, 0);

    return `${normalizedPrefix}${String(largestNumber + 1).padStart(2, '0')}`;
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
