import type { Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    orderStatusScope,
} from '../constants/orders.const.js';
import { warehouseItemStatusScope, warehouseOrderAllocationLockNamespace } from '../../warehouse/constants/warehouse.const.js';
import { getNextPalletName } from '../../pallets/utils/palletNaming.js';
import { palletStatusScope } from '../../pallets/constants/pallets.const.js';
import { ProductStockBufferRepository } from '../../products/repository/productStockBuffer.repository.js';
import type { GetOrdersQuery, PatchOrderMenuRequest } from '../types/requests/orders.request.types.js';

const productStockBufferRepository = new ProductStockBufferRepository();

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
            orderNumber: true,
            noPallets: true,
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
            shortcut: true,
        },
    },
    workflowStatus: true,
    sourceWarehouseOrder: {
        select: {
            orderType: true,
            noPallets: true,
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

const orderProductFilesArchiveInclude = {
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
                    manufacturingFiles: {
                        select: {
                            filePath: true,
                            originalName: true,
                        },
                        orderBy: { createdAt: 'asc' },
                    },
                    productionElements: {
                        select: {
                            dxfFilePath: true,
                        },
                        orderBy: [{ name: 'asc' }, { id: 'asc' }],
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

export type OrderProductFilesArchive = Prisma.OrderGetPayload<{
    include: typeof orderProductFilesArchiveInclude;
}>;

export class OrdersRepository {
    async findOrders(query: GetOrdersQuery, departmentSlugs: string[]): Promise<OrderWithDetails[]> {
        return prisma.order.findMany({
            where: {
                AND: [
                    {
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
                    { department: { slug: { in: departmentSlugs } } },
                ],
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

    async findOrderReadySummary(id: number, transaction: Prisma.TransactionClient = prisma): Promise<OrderReadySummary | null> {
        return transaction.order.findUnique({
            where: { id },
            include: orderReadyInclude,
        });
    }

    async findOrderProductFilesArchive(id: number): Promise<OrderProductFilesArchive | null> {
        return prisma.order.findUnique({
            where: { id },
            include: orderProductFilesArchiveInclude,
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

    async findPalletStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: palletStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findVisiblePallets(order: Pick<OrderReadySummary, 'id' | 'departmentId' | 'sourceWarehouseOrderId'>, transaction: Prisma.TransactionClient = prisma) {
        const filters: Prisma.PalletWhereInput[] = [
            { assignments: { some: { orderId: order.id } } },
        ];

        if (order.sourceWarehouseOrderId) {
            filters.push({
                warehouseOrderId: order.sourceWarehouseOrderId,
                ownerDepartmentId: order.departmentId,
            });
        }

        return transaction.pallet.findMany({
            where: { OR: filters },
            include: {
                workflowStatus: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async updateOrderMetadata(id: number, input: PatchOrderMenuRequest): Promise<OrderWithDetails> {
        return prisma.order.update({
            where: { id },
            data: {
                dateTo: input.dateTo,
                notes: input.notes,
            },
            include: orderInclude,
        });
    }

    async deleteOrderPermanently(id: number): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const order = await transaction.order.findUniqueOrThrow({
                where: { id },
                select: { sourceWarehouseOrderId: true },
            });
            await this.lockSourceWarehouseOrder(order, transaction);
            await productStockBufferRepository.release(transaction, { orderId: id });
            await transaction.order.delete({ where: { id } });
        });
    }

    async lockSourceWarehouseOrder(
        order: { sourceWarehouseOrderId: number | null },
        transaction: Prisma.TransactionClient,
    ): Promise<void> {
        if (order.sourceWarehouseOrderId !== null) {
            await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${warehouseOrderAllocationLockNamespace}, ${order.sourceWarehouseOrderId})`;
        }
    }

    async markReadyForWarehouseWithoutPallets(input: {
        orderId: number;
        departmentId: number;
        departmentPalletPrefix: string;
        sourceWarehouseOrderId: number;
        palletInProgressStatusId: number;
        palletWaitingForPickupStatusId: number;
        orderStatusId: number;
        warehouseItemStatusId: number | null;
        sourceWarehouseOrderItemIds: number[];
    }, transaction: Prisma.TransactionClient): Promise<OrderWithDetails> {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${warehouseOrderAllocationLockNamespace}, ${input.sourceWarehouseOrderId})`;
        const unassignedItems = await transaction.orderItem.count({ where: { orderId: input.orderId, palletId: null } });
        if (unassignedItems > 0) {
            let pallet = await transaction.pallet.findFirst({
                where: {
                    warehouseOrderId: input.sourceWarehouseOrderId,
                    ownerDepartmentId: input.departmentId,
                    statusId: input.palletInProgressStatusId,
                    assignments: { every: { orderId: input.orderId } },
                    items: { every: { orderId: input.orderId } },
                    warehouseItems: { none: {} },
                },
                select: { id: true },
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            });
            if (!pallet) {
                const existingPallets = await transaction.pallet.findMany({
                    where: { warehouseOrderId: input.sourceWarehouseOrderId, ownerDepartmentId: input.departmentId },
                    select: { name: true },
                });
                pallet = await transaction.pallet.create({
                    data: {
                        warehouseOrderId: input.sourceWarehouseOrderId,
                        ownerDepartmentId: input.departmentId,
                        statusId: input.palletInProgressStatusId,
                        name: getNextPalletName(input.departmentPalletPrefix, existingPallets.map((pallet) => pallet.name)),
                        ready: false,
                    },
                    select: { id: true },
                });
            }
            await transaction.palletOrderAssignment.createMany({
                data: [{ palletId: pallet.id, orderId: input.orderId }],
                skipDuplicates: true,
            });
            await transaction.orderItem.updateMany({
                where: { orderId: input.orderId, palletId: null },
                data: { palletId: pallet.id },
            });
        }
        const now = new Date();
        await transaction.pallet.updateMany({
            where: {
                warehouseOrderId: input.sourceWarehouseOrderId,
                ownerDepartmentId: input.departmentId,
                statusId: input.palletInProgressStatusId,
                assignments: { some: { orderId: input.orderId } },
                items: { every: { workflowStatus: { isTerminal: true } } },
                warehouseItems: { every: { workflowStatus: { isTerminal: true } } },
            },
            data: {
                statusId: input.palletWaitingForPickupStatusId,
                ready: true,
                readyForTransportAt: now,
                finishedAt: now,
            },
        });
        return this.markReadyForWarehouse(input, transaction);
    }

    async markReadyForWarehouse(
        input: {
            orderId: number;
            orderStatusId: number;
            warehouseItemStatusId: number | null;
            sourceWarehouseOrderItemIds: number[];
        },
        transaction: Prisma.TransactionClient,
    ): Promise<OrderWithDetails> {
        await transaction.order.update({
            where: { id: input.orderId },
            data: { statusId: input.orderStatusId },
        });
        await productStockBufferRepository.release(transaction, { orderId: input.orderId });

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
    }
}
