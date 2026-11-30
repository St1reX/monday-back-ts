import { Prisma, type DriverTransportType } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { GetDriverTransportCargoQuery } from '../types/requests/driverTransports.request.types.js';
import { palletStatusCodes, palletStatusScope } from '../../pallets/constants/pallets.const.js';

export const availableTransportPalletWhere = {
    ownerDepartmentId: { not: null },
    ready: true,
    readyForTransportAt: { not: null },
    workflowStatus: { scope: palletStatusScope, code: palletStatusCodes.waitingForDriverPickup },
    driverTransportPallets: { none: { releasedAt: null } },
    assignments: { some: { order: { isArchived: false } } },
    OR: [{ items: { some: {} } }, { warehouseItems: { some: {} } }],
    items: { every: { workflowStatus: { isTerminal: true } } },
    warehouseItems: { every: { workflowStatus: { isTerminal: true } } },
} satisfies Prisma.PalletWhereInput;

export const availableTransportOrderItemWhere = {
    quantity: { gt: 0 },
    cutAt: { not: null },
    workflowStatus: { isCutStatus: true },
    order: { isArchived: false },
    laser: { active: true },
    driverTransportOrderItems: { none: { releasedAt: null } },
} satisfies Prisma.OrderItemWhereInput;

export function availableTransportShortageWhere(type: DriverTransportType): Prisma.BrakiShortageWhereInput {
    return {
        quantity: { gt: 0 },
        isArchived: false,
        ...(type === 'cut_parts'
            ? {
                  cutAt: { not: null },
                  workflowStatus: { isCutStatus: true, isArchiveStatus: false },
                  laser: { active: true },
              }
            : {
                  finishedAt: { not: null },
                  workflowStatus: { isTerminal: true, isArchiveStatus: false },
              }),
        driverTransportShortages: { none: { transportType: type, releasedAt: null } },
    };
}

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
                          ...availableTransportPalletWhere,
                          ownerDepartmentId: input.departmentId ?? { not: null },
                          driverTransportPallets: { none: reservation },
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
                          ...availableTransportOrderItemWhere,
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
                          ...availableTransportShortageWhere(input.type),
                          ...(input.type === 'cut_parts'
                              ? { laser: { active: true, productionSiteId: input.pickupProductionSiteId } }
                              : {}),
                          driverTransportShortages: { none: { ...reservation, transportType: input.type } },
                      },
                      select: { id: true, quantity: true, department: { select: { slug: true } } },
                  });
        return { pallets, orderItems, shortages };
    }

    async findSelectableOrders(departmentIds?: number[]) {
        const availablePallet = {
            ...availableTransportPalletWhere,
            ownerDepartmentId: departmentIds ? { in: departmentIds } : { not: null },
        } satisfies Prisma.PalletWhereInput;
        return prisma.order.findMany({
            where: {
                isArchived: false,
                departmentId: departmentIds ? { in: departmentIds } : undefined,
                palletAssignments: {
                    some: {
                        pallet: availablePallet,
                    },
                },
            },
            select: {
                id: true,
                name: true,
                company: true,
                dateTo: true,
                contractor: { select: { name: true } },
                department: { select: { id: true, name: true } },
                sourceWarehouseOrder: { select: { id: true, orderNumber: true, company: true, dateTo: true } },
                palletAssignments: {
                    where: { pallet: availablePallet },
                    select: {
                        pallet: {
                            select: {
                                id: true,
                                name: true,
                                type: true,
                                manualWeightKg: true,
                                extraWeight: true,
                                items: { select: { quantity: true, product: { select: { weightKg: true } } } },
                                warehouseItems: { select: { quantity: true, product: { select: { weightKg: true } } } },
                            },
                        },
                    },
                    orderBy: { palletId: 'asc' },
                },
            },
            orderBy: { id: 'desc' },
        });
    }

    async findSelectableLasers() {
        return prisma.laser.findMany({
            where: { active: true, productionSiteId: { not: null } },
            select: { id: true, name: true, productionSiteId: true, productionSite: { select: { name: true } } },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    async findSelectableDepartments(departmentIds?: number[]) {
        return prisma.department.findMany({
            where: { active: 1, id: departmentIds ? { in: departmentIds } : undefined },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        });
    }

    async findSelectableCargo(query: GetDriverTransportCargoQuery, departmentIds?: number[]) {
        const pallets =
            query.type !== 'container'
                ? []
                : await prisma.pallet.findMany({
                      where: {
                          ...availableTransportPalletWhere,
                          ownerDepartmentId: departmentIds ? { in: departmentIds } : { not: null },
                          assignments: {
                              some: {
                                  orderId: { in: query.orderIds },
                                  order: {
                                      isArchived: false,
                                      departmentId: departmentIds ? { in: departmentIds } : undefined,
                                  },
                              },
                          },
                      },
                      select: {
                          id: true,
                          name: true,
                          type: true,
                          manualWeightKg: true,
                          extraWeight: true,
                          items: { select: { quantity: true, product: { select: { weightKg: true } } } },
                          warehouseItems: { select: { quantity: true, product: { select: { weightKg: true } } } },
                      },
                      orderBy: { id: 'asc' },
                  });
        const orderItems =
            query.type !== 'cut_parts'
                ? []
                : await prisma.orderItem.findMany({
                      where: {
                          ...availableTransportOrderItemWhere,
                          laserId: query.laserId,
                          laser: { active: true, productionSiteId: { not: null } },
                          order: { isArchived: false, departmentId: departmentIds ? { in: departmentIds } : undefined },
                      },
                      select: {
                          id: true,
                          quantity: true,
                          orderId: true,
                          product: { select: { skuCode: true, model: true } },
                      },
                      orderBy: { id: 'asc' },
                  });
        const shortages =
            query.type === 'container'
                ? []
                : await prisma.brakiShortage.findMany({
                      where: {
                          ...availableTransportShortageWhere(query.type),
                          departmentId:
                              query.type === 'finished_shortages'
                                  ? query.departmentId
                                  : departmentIds
                                    ? { in: departmentIds }
                                    : undefined,
                          ...(query.type === 'cut_parts'
                              ? { laserId: query.laserId, laser: { active: true, productionSiteId: { not: null } } }
                              : {}),
                      },
                      select: {
                          id: true,
                          quantity: true,
                          productName: true,
                          skuCode: true,
                          product: { select: { skuCode: true, model: true } },
                      },
                      orderBy: { id: 'asc' },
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
