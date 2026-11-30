import type { Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { orderItemStatusScope } from '../constants/orders.const.js';
import type { CreateCuttingPalletRequest } from '../types/requests/cuttingPallets.request.types.js';

const cuttingPalletItemInclude = {
    orderItem: {
        include: {
            workflowStatus: true,
            product: {
                select: {
                    id: true,
                    skuCode: true,
                    model: true,
                },
            },
        },
    },
} satisfies Prisma.CuttingPalletItemInclude;

const cuttingPalletInclude = {
    items: {
        include: cuttingPalletItemInclude,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
} satisfies Prisma.CuttingPalletInclude;

export type CuttingPalletWithDetails = Prisma.CuttingPalletGetPayload<{
    include: typeof cuttingPalletInclude;
}>;

export type CuttingPalletOrderContext = {
    id: number;
    departmentId: number;
    isArchived: boolean;
    name: string | null;
    department: {
        slug: string;
    };
    workflowStatus: {
        code: string;
    } | null;
};

type CuttingPalletItemContext = Prisma.CuttingPalletItemGetPayload<{
    include: typeof cuttingPalletItemInclude;
}>;

export type CuttingPalletOrderItemContext = {
    id: number;
    updatedAt: Date;
    laserId: number | null;
    laser: { type: string; active: boolean } | null;
    cutAt: Date | null;
    workflowStatus: {
        code: string;
    } | null;
};

export class CuttingPalletsRepository {
    async findOrderContext(orderId: number): Promise<CuttingPalletOrderContext | null> {
        return prisma.order.findUnique({
            where: { id: orderId },
            select: {
                id: true,
                departmentId: true,
                isArchived: true,
                name: true,
                department: { select: { slug: true } },
                workflowStatus: { select: { code: true } },
            },
        });
    }

    async findPallets(orderId: number): Promise<CuttingPalletWithDetails[]> {
        return prisma.cuttingPallet.findMany({
            where: { orderId },
            include: cuttingPalletInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findCutStatus(departmentId: number): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: orderItemStatusScope,
                departmentId,
                active: true,
                isCutStatus: true,
            },
        });
    }

    async findLaserCutStatus(): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: 'laser',
                code: 'LASER_CUT',
                active: true,
                departmentId: null,
            },
        });
    }

    async findPallet(orderId: number, cuttingPalletId: number): Promise<CuttingPalletWithDetails | null> {
        return prisma.cuttingPallet.findFirst({
            where: { id: cuttingPalletId, orderId },
            include: cuttingPalletInclude,
        });
    }

    async createPallet(
        order: CuttingPalletOrderContext,
        input: CreateCuttingPalletRequest,
    ): Promise<CuttingPalletWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const pallets = await transaction.cuttingPallet.findMany({
                where: { orderId: order.id },
                select: { name: true, sortOrder: true },
            });
            const palletNumber = pallets.reduce((largest, pallet) => {
                const match = /^Paleta (\d+) - /.exec(pallet.name);
                return match?.[1] ? Math.max(largest, Number.parseInt(match[1], 10)) : largest;
            }, 0) + 1;

            return transaction.cuttingPallet.create({
                data: {
                    orderId: order.id,
                    departmentId: order.departmentId,
                    name: `Paleta ${palletNumber} - ${order.name || `Zamówienie #${order.id}`}`,
                    person: input.person ?? null,
                    sortOrder: Math.max(-1, ...pallets.map((pallet) => pallet.sortOrder ?? -1)) + 1,
                },
                include: cuttingPalletInclude,
            });
        });
    }

    async deletePallet(cuttingPalletId: number): Promise<void> {
        await prisma.cuttingPallet.delete({ where: { id: cuttingPalletId } });
    }

    async findItemAssignment(orderId: number, itemId: number): Promise<CuttingPalletItemContext | null> {
        return prisma.cuttingPalletItem.findFirst({
            where: {
                orderItemId: itemId,
                cuttingPallet: { orderId },
            },
            include: cuttingPalletItemInclude,
        });
    }

    async findOrderItem(orderId: number, itemId: number): Promise<CuttingPalletOrderItemContext | null> {
        return prisma.orderItem.findFirst({
            where: { id: itemId, orderId },
            select: {
                id: true,
                updatedAt: true,
                laserId: true,
                laser: { select: { type: true, active: true } },
                cutAt: true,
                workflowStatus: { select: { code: true } },
            },
        });
    }

    async findOrderItemState(orderId: number, itemId: number): Promise<{
        updatedAt: Date;
        workflowStatus: WorkflowStatus | null;
    } | null> {
        return prisma.orderItem.findFirst({
            where: { id: itemId, orderId },
            select: {
                updatedAt: true,
                workflowStatus: true,
            },
        });
    }

    async assignItem(input: {
        orderId: number;
        itemId: number;
        departmentId: number;
        cuttingPalletId: number | null;
        previousStatus: string | null;
        appliedStatus: string | null;
        appliedStatusId: number | null;
        laserStatusId?: number;
        cutAt?: Date;
    }): Promise<{ affectedPalletIds: number[]; statusChanged: boolean }> {
        return prisma.$transaction(async (transaction) => {
            const assignment = await transaction.cuttingPalletItem.findFirst({
                where: {
                    orderItemId: input.itemId,
                    cuttingPallet: { orderId: input.orderId },
                },
                include: {
                    orderItem: { include: { workflowStatus: true } },
                },
            });

            if (input.cuttingPalletId) {
                if (assignment?.cuttingPalletId === input.cuttingPalletId) {
                    return { affectedPalletIds: [input.cuttingPalletId], statusChanged: false };
                }

                if (assignment) {
                    await transaction.cuttingPalletItem.update({
                        where: { id: assignment.id },
                        data: { cuttingPalletId: input.cuttingPalletId },
                    });
                    return {
                        affectedPalletIds: [assignment.cuttingPalletId, input.cuttingPalletId],
                        statusChanged: false,
                    };
                }

                await transaction.cuttingPalletItem.create({
                    data: {
                        cuttingPalletId: input.cuttingPalletId,
                        orderItemId: input.itemId,
                        previousStatus: input.previousStatus,
                        appliedStatus: input.appliedStatus,
                        sortOrder: 0,
                    },
                });
                await transaction.orderItem.update({
                    where: { id: input.itemId, orderId: input.orderId },
                    data: {
                        statusId: input.appliedStatusId,
                        laserStatusId: input.laserStatusId,
                        cutAt: input.cutAt,
                    },
                });

                return { affectedPalletIds: [input.cuttingPalletId], statusChanged: true };
            }

            if (!assignment) return { affectedPalletIds: [], statusChanged: false };

            const shouldRestoreStatus = assignment.orderItem?.workflowStatus?.code === assignment.appliedStatus;
            const departmentPreviousStatus = shouldRestoreStatus && assignment.previousStatus
                ? await transaction.workflowStatus.findFirst({
                    where: {
                        scope: orderItemStatusScope,
                        code: assignment.previousStatus,
                        active: true,
                        departmentId: input.departmentId,
                    },
                })
                : null;
            const previousStatus = departmentPreviousStatus ?? (
                shouldRestoreStatus && assignment.previousStatus
                    ? await transaction.workflowStatus.findFirst({
                        where: {
                            scope: orderItemStatusScope,
                            code: assignment.previousStatus,
                            active: true,
                            departmentId: null,
                        },
                    })
                    : null
            );

            await transaction.cuttingPalletItem.delete({ where: { id: assignment.id } });

            if (shouldRestoreStatus) {
                await transaction.orderItem.update({
                    where: { id: input.itemId, orderId: input.orderId },
                    data: { statusId: previousStatus?.id ?? null },
                });
            }

            return { affectedPalletIds: [assignment.cuttingPalletId], statusChanged: shouldRestoreStatus };
        });
    }

}
