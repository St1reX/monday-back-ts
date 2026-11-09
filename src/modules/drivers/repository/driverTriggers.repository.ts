import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddDriverTriggerRequest,
    GetDriverTriggersQuery,
    PatchDriverTriggerRequest,
} from '../types/requests/driverTriggers.request.types.js';

const locationSelect = { id: true, slug: true, name: true } as const;
const driverTriggerInclude = {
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

    async updateTrigger(id: number, data: PatchDriverTriggerRequest): Promise<DriverTriggerWithDetails> {
        return prisma.driverTrigger.update({ where: { id }, data, include: driverTriggerInclude });
    }

    async deactivateTrigger(id: number): Promise<void> {
        await prisma.driverTrigger.update({ where: { id }, data: { active: false } });
    }

    async findTriggerReferences(input: AddDriverTriggerRequest) {
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const productionSiteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter((id) => id !== null);
        const [department, contractor, warehouses, productionSites] = await Promise.all([
            prisma.department.findUnique({ where: { id: input.departmentId }, select: { id: true, active: true } }),
            input.contractorId === null ? null : prisma.orderContractor.findUnique({
                where: { id: input.contractorId }, select: { id: true, active: true },
            }),
            prisma.warehouse.findMany({ where: { id: { in: warehouseIds } }, select: { id: true, active: true } }),
            prisma.productionSite.findMany({ where: { id: { in: productionSiteIds } }, select: { id: true } }),
        ]);
        return { department, contractor, warehouses, productionSites };
    }
}
