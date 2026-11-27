import { Prisma, type DriverTransportType } from '@prisma/client';
import { palletStatusCodes, palletStatusScope } from '../../pallets/constants/pallets.const.js';

export type DriverTransportCargoSelection = {
    type: DriverTransportType;
    departmentId: number | null;
    pickupProductionSiteId: number | null;
    palletIds: number[];
    orderItemIds: number[];
    shortageIds: number[];
};

export class DriverTransportCargoRepository {
    async findAvailableCargo(
        transaction: Prisma.TransactionClient,
        input: DriverTransportCargoSelection,
        currentTransportId?: number,
    ) {
        const reservation = {
            releasedAt: null,
            ...(currentTransportId === undefined ? {} : { transportId: { not: currentTransportId } }),
        };
        // Every creator/reopening locks cargo in the same order before checking reservations.
        if (input.palletIds.length > 0) {
            await transaction.$queryRaw`SELECT id FROM order_pallets WHERE id IN (${Prisma.join(input.palletIds)}) ORDER BY id FOR UPDATE`;
        }
        if (input.orderItemIds.length > 0) {
            await transaction.$queryRaw`SELECT id FROM order_items WHERE id IN (${Prisma.join(input.orderItemIds)}) ORDER BY id FOR UPDATE`;
        }
        if (input.shortageIds.length > 0) {
            await transaction.$queryRaw`SELECT id FROM braki_shortages WHERE id IN (${Prisma.join(input.shortageIds)}) ORDER BY id FOR UPDATE`;
        }

        const pallets =
            input.palletIds.length === 0
                ? []
                : await transaction.pallet.findMany({
                      where: {
                          id: { in: input.palletIds },
                          ownerDepartmentId: input.departmentId ?? { not: null },
                          ready: true,
                          readyForTransportAt: { not: null },
                          workflowStatus: { scope: palletStatusScope, code: palletStatusCodes.waitingForDriverPickup },
                          driverTransportPallets: { none: reservation },
                          assignments: { some: { order: { isArchived: false } } },
                          OR: [{ items: { some: {} } }, { warehouseItems: { some: {} } }],
                          items: { every: { workflowStatus: { isTerminal: true } } },
                          warehouseItems: { every: { workflowStatus: { isTerminal: true } } },
                      },
                      select: {
                          id: true,
                          type: true,
                          manualWeightKg: true,
                          extraWeight: true,
                          ownerDepartment: { select: { slug: true } },
                          items: { select: { quantity: true, product: { select: { weightKg: true } } } },
                          warehouseItems: { select: { quantity: true, product: { select: { weightKg: true } } } },
                      },
                  });
        const orderItems =
            input.orderItemIds.length === 0
                ? []
                : await transaction.orderItem.findMany({
                      where: {
                          id: { in: input.orderItemIds },
                          quantity: { gt: 0 },
                          cutAt: { not: null },
                          workflowStatus: { isCutStatus: true },
                          order: { isArchived: false, departmentId: input.departmentId ?? undefined },
                          laser: { active: true, productionSiteId: input.pickupProductionSiteId },
                          driverTransportOrderItems: { none: reservation },
                      },
                      select: {
                          id: true,
                          quantity: true,
                          order: { select: { department: { select: { slug: true } } } },
                      },
                  });
        const shortages =
            input.shortageIds.length === 0
                ? []
                : await transaction.brakiShortage.findMany({
                      where: {
                          id: { in: input.shortageIds },
                          departmentId: input.departmentId ?? undefined,
                          quantity: { gt: 0 },
                          isArchived: false,
                          ...(input.type === 'cut_parts'
                              ? {
                                    cutAt: { not: null },
                                    workflowStatus: { isCutStatus: true, isArchiveStatus: false },
                                    laser: { active: true, productionSiteId: input.pickupProductionSiteId },
                                }
                              : {
                                    finishedAt: { not: null },
                                    workflowStatus: { isTerminal: true, isArchiveStatus: false },
                                }),
                          driverTransportShortages: { none: { ...reservation, transportType: input.type } },
                      },
                      select: { id: true, quantity: true, department: { select: { slug: true } } },
                  });
        return { pallets, orderItems, shortages };
    }

    async releaseCargo(transaction: Prisma.TransactionClient, transportId: number): Promise<void> {
        const releasedAt = new Date();
        await transaction.driverTransportPallet.updateMany({
            where: { transportId, releasedAt: null },
            data: { releasedAt },
        });
        await transaction.driverTransportOrderItem.updateMany({
            where: { transportId, releasedAt: null },
            data: { releasedAt },
        });
        await transaction.driverTransportShortage.updateMany({
            where: { transportId, releasedAt: null },
            data: { releasedAt },
        });
    }

    async restoreCargo(transaction: Prisma.TransactionClient, transportId: number): Promise<void> {
        await transaction.driverTransportPallet.updateMany({ where: { transportId }, data: { releasedAt: null } });
        await transaction.driverTransportOrderItem.updateMany({ where: { transportId }, data: { releasedAt: null } });
        await transaction.driverTransportShortage.updateMany({ where: { transportId }, data: { releasedAt: null } });
    }
}
