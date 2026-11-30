import type { Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { driverTransportStatusScope } from '../constants/drivers.const.js';
import type { AddManualDriverTransportRequest, GetDriverTransportsQuery } from '../types/requests/driverTransports.request.types.js';
import { lockDriverTransport } from './driverTransport.lock.js';

const transportInclude = {
    department: { select: { id: true, slug: true, name: true } },
    workflowStatus: true,
    creator: { select: { id: true, username: true } },
    driver: { select: { id: true, username: true } },
    pickupWarehouse: true,
    pickupProductionSite: true,
    deliveryWarehouse: true,
    deliveryProductionSite: true,
    orderItems: {
        include: { orderItem: { select: { orderId: true, product: { select: { skuCode: true, model: true } } } } },
        orderBy: { orderItemId: 'asc' },
    },
    shortages: {
        include: { shortage: { select: { departmentId: true, productName: true, product: { select: { skuCode: true, model: true } } } } },
        orderBy: { shortageId: 'asc' },
    },
    pallets: {
        include: {
            pallet: {
                select: {
                    id: true, name: true, type: true, workflowStatus: true,
                    warehouseOrderId: true,
                    assignments: { select: { orderId: true } },
                },
            },
        },
        orderBy: { palletId: 'asc' },
    },
} satisfies Prisma.DriverTransportInclude;

export type DriverTransportWithDetails = Prisma.DriverTransportGetPayload<{ include: typeof transportInclude }>;
export type DriverTransportSocketData = Pick<DriverTransportWithDetails,
    'id' | 'source' | 'type' | 'departmentId' | 'driverId' | 'updatedAt' | 'workflowStatus' | 'pallets' | 'orderItems' | 'shortages'>;

const activeTransportSelect = {
    id: true,
    source: true,
    type: true,
    notes: true,
    createdAt: true,
    creator: { select: { id: true, username: true } },
    workflowStatus: { select: { code: true, label: true, color: true } },
    pickupWarehouse: { select: { id: true, name: true } },
    pickupProductionSite: { select: { id: true, name: true } },
    deliveryWarehouse: { select: { id: true, name: true } },
    deliveryProductionSite: { select: { id: true, name: true } },
    _count: { select: { pallets: true, orderItems: true, shortages: true } },
} satisfies Prisma.DriverTransportSelect;

export type ActiveDriverTransport = Prisma.DriverTransportGetPayload<{ select: typeof activeTransportSelect }>;

type TransportStateUpdate = {
    statusId: number;
    driverId?: number | null;
    acceptedAt?: Date | null;
    pickedUpAt?: Date | null;
    deliveredAt?: Date | null;
};

type TransportPalletStateUpdate = {
    statusId: number;
    pickedUpAt?: Date | null;
    pickedUpById?: number | null;
    deliveredAt?: Date | null;
    deliveredById?: number | null;
};

export class DriverTransportsRepository {
    async findDriver(transaction: Prisma.TransactionClient, id: number) {
        return transaction.appUser.findFirst({ where: { id, role: { slug: 'driver' } }, select: { id: true } });
    }

    async findTransportLocations() {
        const [warehouses, productionSites] = await Promise.all([
            prisma.warehouse.findMany({ where: { active: 1 }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
            prisma.productionSite.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        return { warehouses, productionSites };
    }

    async findActiveTransports(): Promise<ActiveDriverTransport[]> {
        return prisma.driverTransport.findMany({
            where: { workflowStatus: { isTerminal: false } },
            select: activeTransportSelect,
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatuses() {
        return prisma.workflowStatus.findMany({
            where: { scope: driverTransportStatusScope, departmentId: null, active: true },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findDrivers() {
        return prisma.appUser.findMany({
            where: { role: { slug: 'driver' } },
            select: { id: true, username: true },
            orderBy: { username: 'asc' },
        });
    }

    async findTransports(query: GetDriverTransportsQuery, userId: number): Promise<DriverTransportWithDetails[]> {
        return prisma.driverTransport.findMany({
            where: {
                ...(query.beforeId !== undefined ? { id: { lt: query.beforeId } } : {}),
                departmentId: query.departmentId,
                driverId: query.mine ? userId : query.driverId,
                source: query.source,
                type: query.type,
                ...(query.status ? { workflowStatus: { code: query.status } } : {}),
            },
            include: transportInclude,
            orderBy: { id: 'desc' },
            take: query.limit,
        });
    }

    async findTransportById(id: number, transaction: Prisma.TransactionClient = prisma): Promise<DriverTransportWithDetails | null> {
        return transaction.driverTransport.findUnique({ where: { id }, include: transportInclude });
    }

    async withTransportTransaction<T>(id: number, operation: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T> {
        return prisma.$transaction(async (transaction) => {
            await lockDriverTransport(transaction, id);
            return operation(transaction);
        });
    }

    async findStatus(transaction: Prisma.TransactionClient, scope: string, code: string) {
        return transaction.workflowStatus.findFirst({
            where: { scope, code, departmentId: null, active: true },
            select: { id: true },
        });
    }

    async updateTransport(transaction: Prisma.TransactionClient, id: number, data: TransportStateUpdate): Promise<DriverTransportWithDetails> {
        return transaction.driverTransport.update({ where: { id }, data, include: transportInclude });
    }

    async updateTransportPallets(transaction: Prisma.TransactionClient, transportId: number, expectedStatusId: number, data: TransportPalletStateUpdate): Promise<number> {
        const result = await transaction.pallet.updateMany({
            where: { driverTransportPallets: { some: { transportId, releasedAt: null } }, statusId: expectedStatusId },
            data,
        });
        return result.count;
    }

    async findManualTransportReferences(input: AddManualDriverTransportRequest) {
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const siteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter((id) => id !== null);
        const [department, warehouses, productionSites] = await Promise.all([
            input.departmentId === null ? Promise.resolve(null) : prisma.department.findUnique({
                where: { id: input.departmentId }, select: { id: true, slug: true, active: true },
            }),
            prisma.warehouse.findMany({ where: { id: { in: warehouseIds } }, select: { id: true, active: true } }),
            prisma.productionSite.findMany({ where: { id: { in: siteIds } }, select: { id: true } }),
        ]);
        return { department, warehouses, productionSites };
    }

    async withCreationTransaction<T>(operation: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T> {
        return prisma.$transaction(operation, { maxWait: 10_000, timeout: 30_000 });
    }

    async createTransport(transaction: Prisma.TransactionClient, data: Prisma.DriverTransportUncheckedCreateInput): Promise<DriverTransportWithDetails> {
        return transaction.driverTransport.create({ data, include: transportInclude });
    }
}
