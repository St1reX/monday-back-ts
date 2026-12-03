import { type Prisma, MachineType } from '@prisma/client';

import { driverTransportTypes } from '../constants/drivers.const.js';
import { prisma } from '../../../config/prisma.js';
import type {
    AddDriverTriggerRequest,
    GetDriverTriggersQuery,
    PatchDriverTriggerRequest,
} from '../types/requests/driverTriggers.request.types.js';

const locationSelect = { id: true, slug: true, name: true } as const;
const driverTriggerInclude = {
    laser: { select: { id: true, name: true, productionSiteId: true } },
    department: { select: { id: true, slug: true, name: true } },
    contractor: { select: { id: true, name: true } },
    pickupWarehouse: { select: locationSelect },
    pickupProductionSite: { select: locationSelect },
    deliveryWarehouse: { select: locationSelect },
    deliveryProductionSite: { select: locationSelect },
} satisfies Prisma.DriverTriggerInclude;

export type DriverTriggerWithDetails = Prisma.DriverTriggerGetPayload<{
    include: typeof driverTriggerInclude;
}>;

const scheduledTriggerInclude = {
    contractor: { select: { name: true, active: true } },
    department: { select: { active: true } },
    laser: { select: { type: true, active: true, productionSiteId: true } },
    pickupWarehouse: { select: { active: true } },
    deliveryWarehouse: { select: { active: true } },
} satisfies Prisma.DriverTriggerInclude;

type ScheduledDriverTrigger = Prisma.DriverTriggerGetPayload<{ include: typeof scheduledTriggerInclude }>;

export class DriverTriggersRepository {
    async findTriggers(query: GetDriverTriggersQuery): Promise<DriverTriggerWithDetails[]> {
        return prisma.driverTrigger.findMany({
            where: {
                active: query.active,
                departmentId: query.departmentId,
                contractorId: query.contractorId,
                ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
            },
            include: driverTriggerInclude,
            orderBy: [{ priority: 'desc' }, { id: 'asc' }],
        });
    }

    async findTriggerById(id: number): Promise<DriverTriggerWithDetails | null> {
        return prisma.driverTrigger.findUnique({ where: { id }, include: driverTriggerInclude });
    }

    async createTrigger(data: AddDriverTriggerRequest): Promise<DriverTriggerWithDetails> {
        return prisma.driverTrigger.create({ data, include: driverTriggerInclude });
    }

    async updateTrigger(
        id: number,
        data: PatchDriverTriggerRequest & { scheduleChangedAt?: Date; lastScheduledSlot?: null },
    ): Promise<DriverTriggerWithDetails> {
        return prisma.driverTrigger.update({ where: { id }, data, include: driverTriggerInclude });
    }

    async deactivateTrigger(id: number): Promise<void> {
        await prisma.driverTrigger.update({ where: { id }, data: { active: false } });
    }

    async findTriggerReferences(input: AddDriverTriggerRequest) {
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const productionSiteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter(
            (id) => id !== null,
        );
        const [department, contractor, warehouses, productionSites, laser] = await Promise.all([
            input.departmentId === null
                ? null
                : prisma.department.findUnique({
                      where: { id: input.departmentId },
                      select: { id: true, active: true },
                  }),
            input.contractorId === null
                ? null
                : prisma.orderContractor.findUnique({
                      where: { id: input.contractorId },
                      select: { id: true, active: true },
                  }),
            prisma.warehouse.findMany({ where: { id: { in: warehouseIds } }, select: { id: true, active: true } }),
            prisma.productionSite.findMany({ where: { id: { in: productionSiteIds } }, select: { id: true } }),
            input.laserId === null
                ? null
                : prisma.machine.findUnique({
                      where: { id: input.laserId, type: MachineType.LASER },
                      select: { id: true, active: true, productionSiteId: true },
                  }),
        ]);
        return { department, contractor, warehouses, productionSites, laser };
    }

    async withDepartmentTransaction<T>(
        departmentId: number,
        operation: (transaction: Prisma.TransactionClient) => Promise<T>,
    ): Promise<T> {
        return prisma.$transaction(
            async (transaction) => {
                await this.lockDepartmentAutomation(transaction, departmentId);
                return operation(transaction);
            },
            { maxWait: 10_000, timeout: 30_000 },
        );
    }

    async findActiveConfirmationTriggers(transaction: Prisma.TransactionClient, departmentId: number) {
        return transaction.driverTrigger.findMany({
            where: {
                departmentId,
                active: true,
                type: driverTransportTypes.container,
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

    async findScheduledTriggers() {
        return prisma.driverTrigger.findMany({
            where: { active: true, isCronTrigger: true },
            orderBy: [{ priority: 'desc' }, { id: 'asc' }],
        });
    }

    async withScheduledTriggerTransaction<T>(
        id: number,
        operation: (transaction: Prisma.TransactionClient, trigger: ScheduledDriverTrigger) => Promise<T>,
    ): Promise<T | null> {
        return prisma.$transaction(
            async (transaction) => {
                // Serialize scheduler instances; actual cargo locks also coordinate with manual/event creation.
                await transaction.$executeRaw`SELECT pg_advisory_xact_lock(4219, 0)`;
                const candidate = await transaction.driverTrigger.findUnique({ where: { id } });
                if (!candidate) return null;
                if (candidate.departmentId !== null)
                    await this.lockDepartmentAutomation(transaction, candidate.departmentId);
                await transaction.$queryRaw`SELECT id FROM driver_triggers WHERE id = ${id} FOR UPDATE`;
                const trigger = await transaction.driverTrigger.findUnique({
                    where: { id },
                    include: scheduledTriggerInclude,
                });
                if (!trigger?.active || !trigger.isCronTrigger) return null;
                return operation(transaction, trigger);
            },
            { maxWait: 10_000, timeout: 30_000 },
        );
    }

    async markScheduledSlot(
        transaction: Prisma.TransactionClient,
        id: number,
        slot: string,
        count: number,
    ): Promise<void> {
        await transaction.driverTrigger.update({
            where: { id },
            data: { lastScheduledSlot: slot, lastScheduledAt: new Date(), lastScheduledTransportCount: count },
        });
    }

    private async lockDepartmentAutomation(transaction: Prisma.TransactionClient, departmentId: number): Promise<void> {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(4218, ${departmentId})`;
    }
}
