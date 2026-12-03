import { type Prisma, MachineType } from '@prisma/client';

import { shortageStatusScope } from '../../shortages/constants/shortages.const.js';
import { prisma } from '../../../config/prisma.js';
import type {
    AddMachineRequest,
    GetMachinesQuery,
    PatchMachineRequest,
} from '../types/requests/machines.request.types.js';

const laserOrderItemInclude = {
    product: {
        select: {
            id: true,
            skuCode: true,
            model: true,
            manualDimensions: true,
            imagePath: true,
            thumbnailPath: true,
            dxfFiles: {
                orderBy: { createdAt: 'asc' },
            },
            manufacturingFiles: {
                orderBy: { createdAt: 'asc' },
            },
            productionElements: {
                orderBy: [{ name: 'asc' }, { id: 'asc' }],
            },
        },
    },
    laser: true,
    sourceWarehouseOrderItem: {
        include: {
            warehouseOrder: { include: { contractor: { select: { name: true } } } },
        },
    },
    order: {
        include: {
            department: true,
            sourceWarehouseOrder: { include: { contractor: { select: { name: true } } } },
        },
    },
} satisfies Prisma.OrderItemInclude;

const laserShortageInclude = {
    department: true,
    product: {
        select: {
            id: true,
            skuCode: true,
            model: true,
            manualDimensions: true,
            imagePath: true,
            thumbnailPath: true,
            dxfFiles: {
                orderBy: { createdAt: 'asc' },
            },
            manufacturingFiles: {
                orderBy: { createdAt: 'asc' },
            },
            productionElements: {
                orderBy: [{ name: 'asc' }, { id: 'asc' }],
            },
        },
    },
    laser: true,
} satisfies Prisma.BrakiShortageInclude;

export type LaserOrderItemWithDetails = Prisma.OrderItemGetPayload<{
    include: typeof laserOrderItemInclude;
}>;

export type LaserShortageWithDetails = Prisma.BrakiShortageGetPayload<{
    include: typeof laserShortageInclude;
}>;

export type MachineWithProductionSite = Prisma.MachineGetPayload<{ include: { productionSite: true } }>;

export class MachinesRepository {
    async findMachines(query: GetMachinesQuery): Promise<MachineWithProductionSite[]> {
        return prisma.machine.findMany({
            where: { type: query.type, active: query.active },
            include: { productionSite: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    async findMachineById(id: number): Promise<MachineWithProductionSite | null> {
        return prisma.machine.findUnique({ where: { id }, include: { productionSite: true } });
    }

    async findMachineByName(name: string) {
        return prisma.machine.findUnique({ where: { name }, select: { id: true } });
    }

    async createMachine(data: AddMachineRequest): Promise<MachineWithProductionSite> {
        return prisma.machine.create({ data, include: { productionSite: true } });
    }

    async updateMachine(id: number, data: PatchMachineRequest): Promise<MachineWithProductionSite> {
        return prisma.machine.update({ where: { id }, data, include: { productionSite: true } });
    }

    async findMachineUsage(id: number) {
        return prisma.machine.findUnique({
            where: { id },
            select: { _count: { select: {
                orderItems: true, brakiShortages: true, driverTriggers: true,
                assignedRolls: true, installedRolls: true,
            } } },
        });
    }

    async deactivateMachine(id: number): Promise<void> {
        await prisma.machine.update({ where: { id }, data: { active: false } });
    }
    async findQueuedOrderItems(laserId: number): Promise<LaserOrderItemWithDetails[]> {
        return prisma.orderItem.findMany({
            where: {
                laserId,
                laser: { type: MachineType.LASER },
                cutAt: null,
                order: {
                    isArchived: false,
                },
                OR: [
                    { workflowStatus: null },
                    {
                        workflowStatus: {
                            isTerminal: false,
                        },
                    },
                ],
            },
            include: laserOrderItemInclude,
            orderBy: [
                { orderId: 'desc' },
                { sortOrder: 'asc' },
                { id: 'asc' },
            ],
        });
    }

    async findQueuedShortages(laserId: number): Promise<LaserShortageWithDetails[]> {
        return prisma.brakiShortage.findMany({
            where: {
                laserId,
                laser: { type: MachineType.LASER },
                isArchived: false,
                cutAt: null,
                finishedAt: null,
                workflowStatus: {
                    active: true,
                    scope: shortageStatusScope,
                    isCutStatus: false,
                    isTerminal: false,
                    isArchiveStatus: false,
                },
            },
            include: laserShortageInclude,
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        });
    }

    async findOrderItemHistory(laserId: number, cutoffDate: Date): Promise<LaserOrderItemWithDetails[]> {
        return prisma.orderItem.findMany({
            where: {
                laserId,
                laser: { type: MachineType.LASER },
                cutAt: { gte: cutoffDate },
            },
            include: laserOrderItemInclude,
            orderBy: [{ cutAt: 'desc' }, { id: 'desc' }],
        });
    }

    async findShortageHistory(laserId: number, cutoffDate: Date): Promise<LaserShortageWithDetails[]> {
        return prisma.brakiShortage.findMany({
            where: {
                laserId,
                laser: { type: MachineType.LASER },
                OR: [
                    { cutAt: { gte: cutoffDate } },
                    { finishedAt: { gte: cutoffDate } },
                ],
            },
            include: laserShortageInclude,
            orderBy: [{ cutAt: 'desc' }, { finishedAt: 'desc' }, { id: 'desc' }],
        });
    }
}
