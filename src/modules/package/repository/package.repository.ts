import type { OrderContractorCourier, Prisma, WorkflowStatus } from '@prisma/client';

import { prisma } from '../../../config/prisma.js';
import { printJobStatusScope, printSizes } from '../../print-jobs/constants/printJobs.const.js';
import {
    warehouseItemStatusScope,
    warehousePackageStatusScope,
} from '../../warehouse/constants/warehouse.const.js';
import { lockWarehouseOrder } from '../../warehouse/repository/warehouseOrder.lock.js';

const warehousePackageItemInclude = {
    workflowStatus: true,
    product: {
        select: {
            id: true,
            skuCode: true,
            model: true,
            warehousePosition: true,
            weightKg: true,
            heightCm: true,
            lengthCm: true,
            widthCm: true,
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                },
            },
        },
    },
} satisfies Prisma.WarehouseOrderItemInclude;

const warehousePackageInclude = {
    workflowStatus: true,
    items: {
        include: warehousePackageItemInclude,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
} satisfies Prisma.WarehouseOrderPackageInclude;

export type WarehousePackageWithDetails = Prisma.WarehouseOrderPackageGetPayload<{
    include: typeof warehousePackageInclude;
}> & {
    availableItems?: WarehousePackageItem[];
};

export type WarehousePackageItem = Prisma.WarehouseOrderItemGetPayload<{
    include: typeof warehousePackageItemInclude;
}>;

export type WarehouseSmallOrder = {
    id: number;
    orderNumber: string;
    contractorId: number | null;
    orderType: import('@prisma/client').WarehouseOrderType;
    noContainers: boolean | null;
    workflowStatus: { code: string };
};

export class PackageRepository {
    async findOrderById(id: number): Promise<WarehouseSmallOrder | null> {
        return prisma.warehouseOrder.findUnique({
            where: { id },
            select: {
                id: true,
                orderNumber: true,
                contractorId: true,
                orderType: true,
                noContainers: true,
                workflowStatus: { select: { code: true } },
            },
        });
    }

    async findPackages(orderId: number): Promise<WarehousePackageWithDetails[]> {
        const packages = await prisma.warehouseOrderPackage.findMany({
            where: { warehouseOrderId: orderId },
            include: warehousePackageInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        const availableItems = await this.findAvailableItems(orderId);

        return packages.map((warehousePackage) => ({
            ...warehousePackage,
            availableItems,
        }));
    }

    async findPackageById(orderId: number, packageId: number): Promise<WarehousePackageWithDetails | null> {
        const warehousePackage = await prisma.warehouseOrderPackage.findFirst({
            where: {
                id: packageId,
                warehouseOrderId: orderId,
            },
            include: warehousePackageInclude,
        });

        if (!warehousePackage) return null;

        return {
            ...warehousePackage,
            availableItems: await this.findAvailableItems(orderId),
        };
    }

    async findPackageByName(orderId: number, name: string): Promise<{ id: number } | null> {
        return prisma.warehouseOrderPackage.findFirst({
            where: {
                warehouseOrderId: orderId,
                name,
            },
            select: { id: true },
        });
    }

    async findPackageStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehousePackageStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findItemStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehouseItemStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async createPackage(input: {
        orderId: number;
        statusId: number;
        name?: string;
        weightKg: number | null;
    }): Promise<WarehousePackageWithDetails | null> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, input.orderId);

            const packages = await transaction.warehouseOrderPackage.findMany({
                where: { warehouseOrderId: input.orderId },
                select: { name: true, sortOrder: true },
            });

            if (input.name && packages.some((warehousePackage) => warehousePackage.name === input.name)) {
                return null;
            }

            const nextPackage = getNextPackageData(packages);
            const warehousePackage = await transaction.warehouseOrderPackage.create({
                data: {
                    warehouseOrderId: input.orderId,
                    statusId: input.statusId,
                    name: input.name ?? nextPackage.name,
                    weightKg: input.weightKg,
                    sortOrder: nextPackage.sortOrder,
                },
                select: { id: true },
            });

            return transaction.warehouseOrderPackage.findUniqueOrThrow({
                where: { id: warehousePackage.id },
                include: warehousePackageInclude,
            });
        });
    }

    async updatePackage(input: {
        packageId: number;
        name?: string;
        weightKg?: number | null;
    }): Promise<WarehousePackageWithDetails> {
        return prisma.warehouseOrderPackage.update({
            where: { id: input.packageId },
            data: {
                name: input.name,
                weightKg: input.weightKg,
            },
            include: warehousePackageInclude,
        });
    }

    async deletePackage(packageId: number): Promise<void> {
        await prisma.warehouseOrderPackage.delete({
            where: { id: packageId },
        });
    }

    async findItemById(orderId: number, itemId: number): Promise<WarehousePackageItem | null> {
        return prisma.warehouseOrderItem.findFirst({
            where: {
                id: itemId,
                warehouseOrderId: orderId,
            },
            include: warehousePackageItemInclude,
        });
    }

    async assignItemToPackage(itemId: number, packageId: number | null): Promise<WarehousePackageItem> {
        return prisma.warehouseOrderItem.update({
            where: { id: itemId },
            data: { packageId },
            include: warehousePackageItemInclude,
        });
    }

    async addItemToPackage(input: {
        itemId: number;
        packageId: number;
        collectedStatusId: number;
    }): Promise<WarehousePackageItem> {
        return prisma.$transaction(async (transaction) => {
            const item = await transaction.warehouseOrderItem.findUniqueOrThrow({
                where: { id: input.itemId },
                select: {
                    warehouseOrderId: true,
                    productId: true,
                    quantity: true,
                },
            });
            const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                where: {
                    warehouseOrderId: item.warehouseOrderId,
                    productId: item.productId,
                    statusId: input.collectedStatusId,
                    palletId: null,
                    packageId: input.packageId,
                    id: { not: input.itemId },
                },
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            });

            if (mergeTarget) {
                await transaction.warehouseOrderItem.update({
                    where: { id: mergeTarget.id },
                    data: { quantity: mergeTarget.quantity + item.quantity },
                });
                await transaction.warehouseOrderItem.delete({ where: { id: input.itemId } });

                return transaction.warehouseOrderItem.findUniqueOrThrow({
                    where: { id: mergeTarget.id },
                    include: warehousePackageItemInclude,
                });
            }

            return transaction.warehouseOrderItem.update({
                where: { id: input.itemId },
                data: {
                    packageId: input.packageId,
                    palletId: null,
                    statusId: input.collectedStatusId,
                    errorReason: null,
                },
                include: warehousePackageItemInclude,
            });
        });
    }

    async removeItemFromPackage(input: {
        itemId: number;
        notCollectedStatusId: number;
    }): Promise<WarehousePackageItem> {
        return prisma.$transaction(async (transaction) => {
            const item = await transaction.warehouseOrderItem.findUniqueOrThrow({
                where: { id: input.itemId },
                select: {
                    warehouseOrderId: true,
                    productId: true,
                    quantity: true,
                },
            });
            const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                where: {
                    warehouseOrderId: item.warehouseOrderId,
                    productId: item.productId,
                    statusId: input.notCollectedStatusId,
                    palletId: null,
                    packageId: null,
                    id: { not: input.itemId },
                },
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            });

            if (mergeTarget) {
                await transaction.warehouseOrderItem.update({
                    where: { id: mergeTarget.id },
                    data: { quantity: mergeTarget.quantity + item.quantity },
                });
                await transaction.warehouseOrderItem.delete({ where: { id: input.itemId } });

                return transaction.warehouseOrderItem.findUniqueOrThrow({
                    where: { id: mergeTarget.id },
                    include: warehousePackageItemInclude,
                });
            }

            return transaction.warehouseOrderItem.update({
                where: { id: input.itemId },
                data: {
                    packageId: null,
                    statusId: input.notCollectedStatusId,
                    errorReason: null,
                },
                include: warehousePackageItemInclude,
            });
        });
    }

    async finishPackage(input: {
        packageId: number;
        readyStatusId: number;
        weightKg?: number | null;
    }): Promise<WarehousePackageWithDetails> {
        return prisma.warehouseOrderPackage.update({
            where: { id: input.packageId },
            data: {
                statusId: input.readyStatusId,
                weightKg: input.weightKg,
            },
            include: warehousePackageInclude,
        });
    }

    async updatePackageLabel(input: {
        packageId: number;
        labelProvider: OrderContractorCourier;
        shipmentId: string | null;
        trackingNumber: string | null;
        labelPath: string;
    }): Promise<WarehousePackageWithDetails> {
        return prisma.warehouseOrderPackage.update({
            where: { id: input.packageId },
            data: {
                labelProvider: input.labelProvider,
                shipmentId: input.shipmentId,
                trackingNumber: input.trackingNumber,
                pickedUpByCarrierAt: null,
                labelPath: input.labelPath,
                labelCreatedAt: new Date(),
                errors: [],
            },
            include: warehousePackageInclude,
        });
    }

    async replacePackageErrors(packageId: number, errors: string[]): Promise<void> {
        await prisma.warehouseOrderPackage.update({
            where: { id: packageId },
            data: { errors },
        });
    }

    async findContractorById(id: number) {
        return prisma.orderContractor.findUnique({
            where: { id },
        });
    }

    async updateProductShippingData(
        productId: number,
        data: {
            weightKg?: number;
            heightCm?: number;
            lengthCm?: number;
            widthCm?: number;
        },
    ): Promise<void> {
        await prisma.product.update({
            where: { id: productId },
            data,
        });
    }

    async findActiveWarehousePrintClient(id: number) {
        return prisma.printClient.findFirst({
            where: {
                id,
                warehouseId: { not: null },
                active: 1,
            },
            select: { id: true },
        });
    }

    async findActiveWarehousePrintClients(): Promise<Array<{ id: number; name: string }>> {
        return prisma.printClient.findMany({
            where: { warehouseId: { not: null }, active: 1 },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        });
    }

    async findPrintJobStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: printJobStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async createLabelPrintJob(input: {
        order: WarehouseSmallOrder;
        warehousePackage: WarehousePackageWithDetails;
        printClientId: number;
        pendingStatusId: number;
    }): Promise<{ id: number }> {
        return prisma.printJob.create({
            data: {
                printClientId: input.printClientId,
                skuCode: null,
                productName: `Etykieta ${input.order.orderNumber} ${input.warehousePackage.name}`,
                filePath: input.warehousePackage.labelPath,
                quantity: 1,
                isColor: 0,
                printSize: printSizes.medium,
                statusId: input.pendingStatusId,
            },
            select: { id: true },
        });
    }

    async updatePackagePrintJob(packageId: number, printJobId: number): Promise<WarehousePackageWithDetails> {
        return prisma.warehouseOrderPackage.update({
            where: { id: packageId },
            data: { printJobId },
            include: warehousePackageInclude,
        });
    }

    private async findAvailableItems(orderId: number): Promise<WarehousePackageItem[]> {
        return prisma.warehouseOrderItem.findMany({
            where: {
                warehouseOrderId: orderId,
                packageId: null,
            },
            include: warehousePackageItemInclude,
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }
}

function getNextPackageData(
    packages: Array<{ name: string; sortOrder: number | null }>,
): { name: string; sortOrder: number } {
    const usedNumbers = new Set(
        packages
            .map((warehousePackage) => Number.parseInt(warehousePackage.name.replace(/^P/i, ''), 10))
            .filter(Number.isFinite),
    );
    let sequence = 1;

    while (usedNumbers.has(sequence)) sequence += 1;

    return {
        name: `P${String(sequence).padStart(2, '0')}`,
        sortOrder: Math.max(-1, ...packages.map((warehousePackage) => warehousePackage.sortOrder ?? -1)) + 1,
    };
}
