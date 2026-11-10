import type { DriverTrigger, Prisma } from '@prisma/client';
import { driverTransportSocketSelect, type DriverTransportSocketData } from './driverTransports.repository.js';
import { prisma } from '../../../config/prisma.js';
import { palletStatusCodes, palletStatusScope } from '../../pallets/constants/pallets.const.js';
import { driverAutomationLockNamespace, driverTransportStatusCodes, driverTransportStatusScope } from '../constants/drivers.const.js';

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

export type AutomaticTransportPallet = {
    id: number;
    weightKg: number;
};

export class DriverAutomationRepository {
    async withDepartmentTransaction<T>(
        departmentId: number,
        operation: (transaction: Prisma.TransactionClient) => Promise<T>,
    ): Promise<T> {
        return prisma.$transaction(async (transaction) => {
            await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${driverAutomationLockNamespace}, ${departmentId})`;
            return operation(transaction);
        }, { maxWait: 10_000, timeout: 30_000 });
    }

    async findActiveTriggers(transaction: Prisma.TransactionClient, departmentId: number) {
        return transaction.driverTrigger.findMany({
            where: {
                departmentId,
                active: true,
                department: { active: 1 },
                AND: [
                    { OR: [{ contractorId: null }, { contractor: { active: true } }] },
                    { OR: [{ pickupWarehouseId: null }, { pickupWarehouse: { active: 1 } }] },
                    { OR: [{ deliveryWarehouseId: null }, { deliveryWarehouse: { active: 1 } }] },
                ],
            },
            include: { contractor: { select: { name: true } } },
            orderBy: [{ priority: 'desc' }, { id: 'asc' }],
        });
    }

    async findPendingPallets(transaction: Prisma.TransactionClient, departmentId: number): Promise<PendingDriverPallet[]> {
        return transaction.pallet.findMany({
            where: {
                ownerDepartmentId: departmentId,
                ready: true,
                readyForTransportAt: { not: null },
                workflowStatus: { scope: palletStatusScope, code: palletStatusCodes.waitingForDriverPickup },
                driverTransportPallet: null,
                assignments: { some: { order: { departmentId, isArchived: false } } },
                OR: [{ items: { some: {} } }, { warehouseItems: { some: {} } }],
                items: { every: { workflowStatus: { isTerminal: true } } },
                warehouseItems: { every: { workflowStatus: { isTerminal: true } } },
            },
            select: pendingPalletSelect,
            orderBy: [{ readyForTransportAt: 'asc' }, { id: 'asc' }],
        });
    }

    async findPendingTransportStatus(transaction: Prisma.TransactionClient) {
        return transaction.workflowStatus.findFirst({
            where: { scope: driverTransportStatusScope, code: driverTransportStatusCodes.pending, departmentId: null, active: true },
            select: { id: true },
        });
    }

    async createTransport(
        transaction: Prisma.TransactionClient,
        input: { trigger: DriverTrigger; statusId: number; createdById: number | null; pallets: AutomaticTransportPallet[] },
    ): Promise<DriverTransportSocketData> {
        const { trigger, pallets } = input;
        return transaction.driverTransport.create({
            data: {
                source: 'automatic',
                departmentId: trigger.departmentId,
                triggerId: trigger.id,
                statusId: input.statusId,
                createdById: input.createdById,
                pickupWarehouseId: trigger.pickupWarehouseId,
                pickupProductionSiteId: trigger.pickupProductionSiteId,
                deliveryWarehouseId: trigger.deliveryWarehouseId,
                deliveryProductionSiteId: trigger.deliveryProductionSiteId,
                weightKg: pallets.reduce((sum, pallet) => sum + pallet.weightKg, 0),
                pallets: {
                    create: pallets.map((pallet) => ({ palletId: pallet.id, weightKg: pallet.weightKg })),
                },
            },
            select: driverTransportSocketSelect,
        });
    }
}
