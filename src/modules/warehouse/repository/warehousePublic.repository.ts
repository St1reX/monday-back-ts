import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';

const publicWarehouseOrderInclude = {
    contractor: { select: { name: true } },
    workflowStatus: true,
    items: {
        include: {
            workflowStatus: true,
            product: {
                select: {
                    skuCode: true,
                    model: true,
                    warehousePosition: true,
                    weightKg: true,
                    department: {
                        select: {
                            name: true,
                        },
                    },
                },
            },
            pallet: {
                select: {
                    id: true,
                    name: true,
                },
            },
            package: {
                select: {
                    id: true,
                    name: true,
                },
            },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
    pallets: {
        include: {
            workflowStatus: true,
            warehouseItems: {
                include: {
                    product: {
                        select: { weightKg: true },
                    },
                },
            },
            items: {
                include: {
                    product: {
                        select: { weightKg: true },
                    },
                },
            },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
    packages: {
        include: {
            workflowStatus: true,
            items: {
                include: {
                    product: {
                        select: { weightKg: true },
                    },
                },
            },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
} satisfies Prisma.WarehouseOrderInclude;

export type PublicWarehouseOrder = Prisma.WarehouseOrderGetPayload<{
    include: typeof publicWarehouseOrderInclude;
}>;

export class WarehousePublicRepository {
    async findOrderByPublicToken(publicToken: string): Promise<PublicWarehouseOrder | null> {
        return prisma.warehouseOrder.findUnique({
            where: { publicShareToken: publicToken },
            include: publicWarehouseOrderInclude,
        });
    }
}
