import type { Laser, Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { shortageStatusScope } from '../../shortages/constants/shortages.const.js';
import type { AddLaserRequest, PatchLaserRequest } from '../types/requests/lasers.request.types.js';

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
            warehouseOrder: true,
        },
    },
    order: {
        include: {
            department: true,
            sourceWarehouseOrder: true,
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

export type LaserWithProductionSite = Prisma.LaserGetPayload<{
    include: { productionSite: true };
}>;

export class LasersRepository {
    async findLasers(): Promise<LaserWithProductionSite[]> {
        return prisma.laser.findMany({
            include: { productionSite: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    async findLaserById(id: number): Promise<LaserWithProductionSite | null> {
        return prisma.laser.findUnique({
            where: { id },
            include: { productionSite: true },
        });
    }

    async findLaserByName(name: string): Promise<Laser | null> {
        return prisma.laser.findUnique({
            where: { name },
        });
    }

    async createLaser(data: AddLaserRequest): Promise<LaserWithProductionSite> {
        return prisma.laser.create({
            include: { productionSite: true },
            data: {
                name: data.name,
                productionSiteId: data.productionSiteId,
                description: data.description || null,
                active: data.active ?? true,
                sortOrder: data.sortOrder ?? 0,
            },
        });
    }

    async updateLaser(id: number, data: PatchLaserRequest): Promise<LaserWithProductionSite> {
        return prisma.laser.update({
            where: { id },
            include: { productionSite: true },
            data,
        });
    }

    async deactivateLaser(id: number): Promise<void> {
        await prisma.laser.update({
            where: { id },
            data: { active: false },
        });
    }

    async findQueuedOrderItems(laserId: number): Promise<LaserOrderItemWithDetails[]> {
        return prisma.orderItem.findMany({
            where: {
                laserId,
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
