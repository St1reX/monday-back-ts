import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { availableTransportPalletWhere } from './driverTransportCargo.repository.js';
import { lockDepartmentDriverAutomation } from './driverAutomation.lock.js';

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
            await lockDepartmentDriverAutomation(transaction, departmentId);
            return operation(transaction);
        }, { maxWait: 10_000, timeout: 30_000 });
    }

    async findActiveTriggers(transaction: Prisma.TransactionClient, departmentId: number) {
        return transaction.driverTrigger.findMany({
            where: {
                departmentId,
                active: true,
                type: 'container',
                isCronTrigger: false,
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
        await transaction.$queryRaw`SELECT p.id FROM order_pallets p
            WHERE p.owner_department_id = ${departmentId} AND p.ready = true AND p.ready_for_transport_at IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM driver_transport_pallets cargo WHERE cargo.pallet_id = p.id AND cargo.released_at IS NULL)
            ORDER BY p.id FOR UPDATE`;
        return transaction.pallet.findMany({
            where: {
                ...availableTransportPalletWhere,
                ownerDepartmentId: departmentId,
                assignments: { some: { order: { departmentId, isArchived: false } } },
            },
            select: pendingPalletSelect,
            orderBy: [{ readyForTransportAt: 'asc' }, { id: 'asc' }],
        });
    }
}
