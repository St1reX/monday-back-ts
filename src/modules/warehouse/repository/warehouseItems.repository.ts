import type { Prisma, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    laserStatusScope,
    orderStatusScope,
} from '../../orders/constants/orders.const.js';
import { ProductStockBufferRepository } from '../../products/repository/productStockBuffer.repository.js';
import {
    virtualWarehousePackageName,
    warehouseItemStatusCodes,
    warehouseItemStatusScope,
    warehouseOrderStatusCodes,
} from '../constants/warehouse.const.js';
import { lockWarehouseOrder } from './warehouseOrder.lock.js';

const productStockBufferRepository = new ProductStockBufferRepository();

const warehouseItemInclude = {
    workflowStatus: true,
    product: {
        select: {
            id: true,
            skuCode: true,
            model: true,
            warehousePosition: true,
            department: {
                select: {
                    id: true,
                    slug: true,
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
    departmentOrderItems: {
        select: {
            pallet: {
                select: {
                    id: true,
                    name: true,
                },
            },
            order: {
                select: {
                    id: true,
                    name: true,
                    department: {
                        select: {
                            name: true,
                        },
                    },
                    _count: {
                        select: {
                            items: true,
                        },
                    },
                },
            },
        },
    },
    warehouseOrder: {
        select: {
            workflowStatus: { select: { code: true } },
            noContainers: true,
            orderType: true,
        },
    },
} satisfies Prisma.WarehouseOrderItemInclude;

const errorWarehouseItemInclude = {
    ...warehouseItemInclude,
    warehouseOrder: {
        select: {
            id: true,
            orderNumber: true,
            contractorId: true,
            dateTo: true,
            noContainers: true,
            orderType: true,
            workflowStatus: { select: { code: true } },
        },
    },
} satisfies Prisma.WarehouseOrderItemInclude;

export type WarehouseItemWithDetails = Prisma.WarehouseOrderItemGetPayload<{
    include: typeof warehouseItemInclude;
}>;

export type ErrorWarehouseItemWithDetails = Prisma.WarehouseOrderItemGetPayload<{
    include: typeof errorWarehouseItemInclude;
}>;

export class WarehouseItemsRepository {
    async findItemById(orderId: number, itemId: number): Promise<WarehouseItemWithDetails | null> {
        return prisma.warehouseOrderItem.findFirst({
            where: {
                id: itemId,
                warehouseOrderId: orderId,
            },
            include: warehouseItemInclude,
        });
    }

    async findErrorItemById(orderId: number, itemId: number): Promise<ErrorWarehouseItemWithDetails | null> {
        return prisma.warehouseOrderItem.findFirst({
            where: {
                id: itemId,
                warehouseOrderId: orderId,
            },
            include: errorWarehouseItemInclude,
        });
    }

    async findVirtualPalletId(orderId: number): Promise<number | null> {
        const pallet = await prisma.pallet.findFirst({
            where: { warehouseOrderId: orderId, ownerDepartmentId: null, name: 'M01' },
            select: { id: true },
        });

        return pallet?.id ?? null;
    }

    async findVirtualPackageId(orderId: number): Promise<number | null> {
        const warehousePackage = await prisma.warehouseOrderPackage.findUnique({
            where: { warehouseOrderId_name: { warehouseOrderId: orderId, name: virtualWarehousePackageName } },
            select: { id: true },
        });
        return warehousePackage?.id ?? null;
    }

    async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehouseItemStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findDepartmentOrderStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: orderStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findLaserStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: laserStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    /**
     * Przy częściowej zmianie zwraca pozostałą część źródłowej pozycji.
     * Przy scaleniu całej pozycji zwraca pozycję docelową, która ma inne ID.
     * Zwraca null, jeśli po uzyskaniu blokady stan nie pozwala już na zmianę.
     */
    async updateItemStatus(input: {
        item: WarehouseItemWithDetails;
        statusId: number;
        statusCode: string;
        quantity?: number;
        palletId?: number | null;
        packageId?: number | null;
    }): Promise<WarehouseItemWithDetails | null> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, input.item.warehouseOrderId);
            // Stan odczytany przed transakcją mógł się zmienić podczas oczekiwania
            // na blokadę. Ponowna kontrola zapobiega zapisowi na nieaktualnych danych.
            const itemStillCollectable = await transaction.warehouseOrderItem.findFirst({
                where: {
                    id: input.item.id,
                    statusId: input.item.statusId,
                    quantity: input.item.quantity,
                    warehouseOrder: { workflowStatus: { code: warehouseOrderStatusCodes.collecting } },
                },
                select: { id: true },
            });
            if (!itemStillCollectable) return null;

            const targetPalletId = input.statusCode === warehouseItemStatusCodes.collected
                ? input.palletId ?? input.item.palletId
                : null;
            const targetPackageId = input.statusCode === warehouseItemStatusCodes.collected
                ? input.packageId ?? input.item.packageId
                : null;
            // Zmienianą ilość przenosimy do pozycji o tym samym produkcie, docelowym
            // statusie i pojemniku (palecie/paczce), a resztę pozostawiamy w źródłowej.
            if (
                input.quantity &&
                input.quantity < input.item.quantity
            ) {
                const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                    where: {
                        warehouseOrderId: input.item.warehouseOrderId,
                        productId: input.item.productId,
                        statusId: input.statusId,
                        palletId: targetPalletId,
                        packageId: targetPackageId,
                        id: { not: input.item.id },
                    },
                    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                });
                if (mergeTarget) {
                    await transaction.warehouseOrderItem.update({
                        where: { id: mergeTarget.id },
                        data: { quantity: mergeTarget.quantity + input.quantity },
                    });
                } else {
                    await transaction.warehouseOrderItem.create({
                        data: {
                            warehouseOrderId: input.item.warehouseOrderId,
                            productId: input.item.productId,
                            statusId: input.statusId,
                            quantity: input.quantity,
                            palletId: targetPalletId,
                            packageId: targetPackageId,
                            sortOrder: input.item.sortOrder,
                        },
                    });
                }

                return transaction.warehouseOrderItem.update({
                    where: { id: input.item.id },
                    data: {
                        quantity: input.item.quantity - input.quantity,
                    },
                    include: warehouseItemInclude,
                });
            }

            // Przy zmianie całej ilości scalamy zgodne pozycje tylko dla tych statusów.
            // Po scaleniu źródłowa pozycja jest usuwana, a zwracana jest docelowa.
            if ([warehouseItemStatusCodes.notCollected, warehouseItemStatusCodes.collected].includes(input.statusCode as never)) {
                const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                    where: {
                        warehouseOrderId: input.item.warehouseOrderId,
                        productId: input.item.productId,
                        statusId: input.statusId,
                        palletId: targetPalletId,
                        packageId: targetPackageId,
                        id: { not: input.item.id },
                    },
                    orderBy: { id: 'asc' },
                });
                if (mergeTarget) {
                    await transaction.warehouseOrderItem.update({
                        where: { id: mergeTarget.id },
                        data: { quantity: mergeTarget.quantity + input.item.quantity },
                    });
                    await transaction.warehouseOrderItem.delete({ where: { id: input.item.id } });
                    return transaction.warehouseOrderItem.findUniqueOrThrow({
                        where: { id: mergeTarget.id },
                        include: warehouseItemInclude,
                    });
                }
            }

            return transaction.warehouseOrderItem.update({
                where: { id: input.item.id },
                data: {
                    statusId: input.statusId,
                    palletId: targetPalletId,
                    packageId: targetPackageId,
                    errorReason: null,
                },
                include: warehouseItemInclude,
            });
        });
    }

    async deleteItem(item: WarehouseItemWithDetails): Promise<Array<{ orderId: number; itemId: number }>> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, item.warehouseOrderId);
            await productStockBufferRepository.release(transaction, { sourceWarehouseOrderItemId: item.id });
            const departmentOrderItems = await transaction.orderItem.findMany({
                where: { sourceWarehouseOrderItemId: item.id },
                select: {
                    id: true,
                    orderId: true,
                    order: {
                        select: {
                            _count: {
                                select: {
                                    items: true,
                                },
                            },
                        },
                    },
                },
            });
            for (const departmentOrderItem of departmentOrderItems) {
                if (departmentOrderItem.order._count.items === 1) {
                    await transaction.order.delete({ where: { id: departmentOrderItem.orderId } });
                    continue;
                }

                await transaction.orderItem.delete({ where: { id: departmentOrderItem.id } });
            }
            await transaction.warehouseOrderItem.delete({
                where: { id: item.id },
            });

            return departmentOrderItems.map((departmentOrderItem) => ({
                orderId: departmentOrderItem.orderId,
                itemId: departmentOrderItem.id,
            }));
        });
    }

    async sendErrorItemToDepartment(input: {
        item: ErrorWarehouseItemWithDetails;
        departmentOrderStatusId: number;
        laserStatusId: number;
        warehouseInProductionStatusId: number;
        createIfMissing: boolean;
    }) {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, input.item.warehouseOrderId);
            const currentItem = await transaction.warehouseOrderItem.findFirst({
                where: {
                    id: input.item.id,
                    workflowStatus: { code: warehouseItemStatusCodes.error },
                    warehouseOrder: {
                        workflowStatus: {
                            code: { in: [warehouseOrderStatusCodes.collecting, warehouseOrderStatusCodes.inProductionShortages] },
                        },
                    },
                },
                select: { quantity: true, sortOrder: true },
            });
            if (!currentItem) return 'item_status_changed';

            const department = input.item.product.department;
            let departmentOrder = await transaction.order.findFirst({
                where: {
                    sourceWarehouseOrderId: input.item.warehouseOrderId,
                    departmentId: department.id,
                    isArchived: false,
                    workflowStatus: {
                        isTerminal: false,
                    },
                },
                include: {
                    department: {
                        select: {
                            slug: true,
                            name: true,
                        },
                    },
                },
                orderBy: { id: 'asc' },
            });
            let created = false;

            if (!departmentOrder && input.createIfMissing) {
                const orderNumber = `${input.item.warehouseOrder.orderNumber}-${department.slug}`;

                departmentOrder = await transaction.order.create({
                    data: {
                        departmentId: department.id,
                        sourceWarehouseOrderId: input.item.warehouseOrderId,
                        statusId: input.departmentOrderStatusId,
                        type: 'standard',
                        name: orderNumber,
                        contractorId: input.item.warehouseOrder.contractorId,
                        dateTo: input.item.warehouseOrder.dateTo,
                    },
                    include: {
                        department: {
                            select: {
                                slug: true,
                                name: true,
                            },
                        },
                    },
                });
                created = true;
            }

            if (!departmentOrder) return null;

            await productStockBufferRepository.release(transaction, { sourceWarehouseOrderItemId: input.item.id });
            await transaction.orderItem.upsert({
                where: {
                    sourceWarehouseOrderItemId: input.item.id,
                },
                create: {
                    orderId: departmentOrder.id,
                    productId: input.item.productId,
                    sourceWarehouseOrderItemId: input.item.id,
                    quantity: currentItem.quantity,
                    stockBufferQuantity: currentItem.quantity,
                    statusId: null,
                    laserStatusId: input.laserStatusId,
                    sortOrder: currentItem.sortOrder,
                },
                update: {
                    orderId: departmentOrder.id,
                    productId: input.item.productId,
                    quantity: currentItem.quantity,
                    stockBufferQuantity: currentItem.quantity,
                    statusId: null,
                    laserStatusId: input.laserStatusId,
                    sortOrder: input.item.sortOrder,
                },
            });
            await productStockBufferRepository.add(transaction, [{
                productId: input.item.productId,
                quantity: currentItem.quantity,
            }]);

            const item = await transaction.warehouseOrderItem.update({
                where: { id: input.item.id },
                data: {
                    palletId: null,
                    packageId: null,
                    statusId: input.warehouseInProductionStatusId,
                    errorReason: null,
                },
                include: warehouseItemInclude,
            });

            return { item, departmentOrder, created };
        });
    }

    async addErrorItemToPallet(input: {
        item: ErrorWarehouseItemWithDetails;
        palletId: number;
        collectedStatusId: number;
    }): Promise<WarehouseItemWithDetails | null> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, input.item.warehouseOrderId);
            const { count } = await transaction.warehouseOrderItem.updateMany({
                where: {
                    id: input.item.id,
                    statusId: input.item.statusId,
                    warehouseOrder: {
                        workflowStatus: {
                            code: { in: [warehouseOrderStatusCodes.collecting, warehouseOrderStatusCodes.inProductionShortages] },
                        },
                    },
                },
                data: {
                    palletId: input.palletId,
                    packageId: null,
                    statusId: input.collectedStatusId,
                    errorReason: null,
                },
            });
            if (!count) return null;

            return transaction.warehouseOrderItem.findUniqueOrThrow({
                where: { id: input.item.id },
                include: warehouseItemInclude,
            });
        });
    }

    async warehousePalletExists(orderId: number, palletId: number): Promise<boolean> {
        const pallet = await prisma.pallet.findFirst({
            where: {
                id: palletId,
                warehouseOrderId: orderId,
                ownerDepartmentId: null,
            },
            select: { id: true },
        });

        return Boolean(pallet);
    }

    async warehousePackageExists(orderId: number, packageId: number): Promise<boolean> {
        const warehousePackage = await prisma.warehouseOrderPackage.findFirst({
            where: { id: packageId, warehouseOrderId: orderId },
            select: { id: true },
        });

        return Boolean(warehousePackage);
    }
}
