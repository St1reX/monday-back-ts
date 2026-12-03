import { Prisma, type DriverTransportType, type DriverTrigger, MachineType } from '@prisma/client';

import { driverTransportTypes } from '../constants/drivers.const.js';
import { prisma } from '../../../config/prisma.js';
import type { GetDriverTransportCargoQuery } from '../types/requests/driverTransports.request.types.js';
import { palletStatusCodes, palletStatusScope } from '../../pallets/constants/pallets.const.js';

const availableTransportPalletWhere = {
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

const availableTransportOrderItemWhere = {
    quantity: { gt: 0 },
    cutAt: { not: null },
    workflowStatus: { isCutStatus: true },
    order: { isArchived: false },
    laser: { type: MachineType.LASER, active: true },
    driverTransportOrderItems: { none: { releasedAt: null } },
} satisfies Prisma.OrderItemWhereInput;

function availableTransportShortageWhere(type: DriverTransportType): Prisma.BrakiShortageWhereInput {
    return {
        quantity: { gt: 0 },
        isArchived: false,
        ...(type === driverTransportTypes.cut_parts
            ? {
                  cutAt: { not: null },
                  workflowStatus: { isCutStatus: true, isArchiveStatus: false },
                  laser: { type: MachineType.LASER, active: true },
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

const pendingPalletSelect = {
    id: true,
    type: true,
    manualWeightKg: true,
    extraWeight: true,
    assignments: {
        select: { order: { select: { id: true, contractorId: true, company: true } } },
    },
    items: { select: { quantity: true, product: { select: { weightKg: true } } } },
    warehouseItems: { select: { quantity: true, product: { select: { weightKg: true } } } },
} satisfies Prisma.PalletSelect;

export type PendingDriverPallet = Prisma.PalletGetPayload<{ select: typeof pendingPalletSelect }>;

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
        await this.lockCargo(transaction, input);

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
                          laser: { type: MachineType.LASER, active: true, productionSiteId: input.pickupProductionSiteId },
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
                          ...(input.type === driverTransportTypes.cut_parts
                              ? { laser: { type: MachineType.LASER, active: true, productionSiteId: input.pickupProductionSiteId } }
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
                sourceWarehouseOrder: { select: { id: true, orderNumber: true, contractor: { select: { name: true } }, dateTo: true } },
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

    async activeLaserExists(id: number): Promise<boolean> {
        const laser = await prisma.machine.findFirst({
            where: { id, type: MachineType.LASER, active: true, productionSiteId: { not: null } },
            select: { id: true },
        });
        return Boolean(laser);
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
            query.type !== driverTransportTypes.container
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
            query.type !== driverTransportTypes.cut_parts
                ? []
                : await prisma.orderItem.findMany({
                      where: {
                          ...availableTransportOrderItemWhere,
                          laserId: query.laserId,
                          laser: { type: MachineType.LASER, active: true, productionSiteId: { not: null } },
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
            query.type === driverTransportTypes.container
                ? []
                : await prisma.brakiShortage.findMany({
                      where: {
                          ...availableTransportShortageWhere(query.type),
                          departmentId:
                              query.type === driverTransportTypes.finished_shortages
                                  ? query.departmentId
                                  : departmentIds
                                    ? { in: departmentIds }
                                    : undefined,
                          ...(query.type === driverTransportTypes.cut_parts
                              ? { laserId: query.laserId, laser: { type: MachineType.LASER, active: true, productionSiteId: { not: null } } }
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

    async findPendingPallets(
        transaction: Prisma.TransactionClient,
        departmentId: number,
    ): Promise<PendingDriverPallet[]> {
        const lockedPallets = await transaction.$queryRaw<Array<{ id: number }>>`SELECT p.id FROM order_pallets p
            WHERE p.owner_department_id = ${departmentId} AND p.ready = true AND p.ready_for_transport_at IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM driver_transport_pallets cargo WHERE cargo.pallet_id = p.id AND cargo.released_at IS NULL)
            ORDER BY p.id FOR UPDATE`;
        return transaction.pallet.findMany({
            where: {
                ...availableTransportPalletWhere,
                id: { in: lockedPallets.map((pallet) => pallet.id) },
                ownerDepartmentId: departmentId,
                assignments: { some: { order: { departmentId, isArchived: false } } },
            },
            select: pendingPalletSelect,
            orderBy: [{ readyForTransportAt: 'asc' }, { id: 'asc' }],
        });
    }

    async findAvailableScheduledParts(
        transaction: Prisma.TransactionClient,
        trigger: Pick<DriverTrigger, 'type' | 'laserId' | 'departmentId'>,
    ) {
        const orderWhere: Prisma.OrderItemWhereInput = {
            ...availableTransportOrderItemWhere,
            laserId: trigger.laserId,
            order: { isArchived: false, departmentId: trigger.departmentId ?? undefined },
        };
        const shortageWhere: Prisma.BrakiShortageWhereInput = {
            ...availableTransportShortageWhere(trigger.type),
            departmentId: trigger.departmentId ?? undefined,
            ...(trigger.type === driverTransportTypes.cut_parts ? { laserId: trigger.laserId } : {}),
        };
        const items =
            trigger.type === driverTransportTypes.cut_parts
                ? await transaction.orderItem.findMany({ where: orderWhere, select: { id: true } })
                : [];
        const shortages = await transaction.brakiShortage.findMany({ where: shortageWhere, select: { id: true } });
        await this.lockCargo(transaction, {
            palletIds: [],
            orderItemIds: items.map((item) => item.id),
            shortageIds: shortages.map((item) => item.id),
        });
        // Recheck only locked candidates: another creator may have reserved them while we waited.
        const availableItems = items.length
            ? await transaction.orderItem.findMany({
                  where: { ...orderWhere, id: { in: items.map((item) => item.id) } },
                  select: { id: true },
              })
            : [];
        const availableShortages = shortages.length
            ? await transaction.brakiShortage.findMany({
                  where: { ...shortageWhere, id: { in: shortages.map((item) => item.id) } },
                  select: { id: true },
              })
            : [];
        return {
            palletIds: [],
            orderItemIds: availableItems.map((item) => item.id),
            shortageIds: availableShortages.map((item) => item.id),
        };
    }

    private async lockCargo(
        transaction: Prisma.TransactionClient,
        ids: { palletIds: number[]; orderItemIds: number[]; shortageIds: number[] },
    ): Promise<void> {
        // Every creator/reopening locks cargo in the same order before checking reservations.
        if (ids.palletIds.length) {
            await transaction.$queryRaw`SELECT id FROM order_pallets WHERE id IN (${Prisma.join(ids.palletIds)}) ORDER BY id FOR UPDATE`;
        }
        if (ids.orderItemIds.length) {
            await transaction.$queryRaw`SELECT id FROM order_items WHERE id IN (${Prisma.join(ids.orderItemIds)}) ORDER BY id FOR UPDATE`;
        }
        if (ids.shortageIds.length) {
            await transaction.$queryRaw`SELECT id FROM braki_shortages WHERE id IN (${Prisma.join(ids.shortageIds)}) ORDER BY id FOR UPDATE`;
        }
    }
}
