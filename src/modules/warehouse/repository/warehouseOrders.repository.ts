import type { Department, Prisma, Product, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    virtualWarehousePackageName,
    warehouseItemStatusScope,
    warehouseItemStatusCodes,
    warehouseOrderTypes,
    warehouseOrderStatusCodes,
    warehouseOrderStatusScope,
    warehousePackageStatusCodes,
} from '../constants/warehouse.const.js';
import { lockWarehouseOrder } from './warehouseOrder.lock.js';
import { palletStatusScope } from '../../pallets/constants/pallets.const.js';
import { printSizes } from '../../print-jobs/constants/printJobs.const.js';
import { ProductStockBufferRepository } from '../../products/repository/productStockBuffer.repository.js';
import type {
    CreateWarehouseOrderRequest,
    GetWarehouseOrdersQuery,
} from '../types/requests/warehouseOrders.request.types.js';

const productStockBufferRepository = new ProductStockBufferRepository();

const warehouseOrderItemInclude = {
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
} satisfies Prisma.WarehouseOrderItemInclude;

const warehouseOrderInclude = {
    contractor: { select: { name: true } },
    creator: {
        select: {
            id: true,
            username: true,
        },
    },
    workflowStatus: true,
    items: {
        include: warehouseOrderItemInclude,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    },
    departmentOrders: {
        where: {
            isArchived: false,
        },
        include: {
            department: {
                select: {
                    id: true,
                    slug: true,
                    name: true,
                    color: true,
                },
            },
            workflowStatus: true,
                items: {
                    include: {
                        workflowStatus: true,
                        sourceWarehouseOrderItem: {
                            select: {
                                workflowStatus: true,
                            },
                        },
                    },
            },
        },
    },
    pallets: {
        select: { ready: true },
    },
    packages: {
        select: {
            workflowStatus: {
                select: {
                    code: true,
                },
            },
        },
    },
    _count: {
        select: {
            pallets: true,
            packages: true,
            departmentOrders: {
                where: { isArchived: false },
            },
        },
    },
} satisfies Prisma.WarehouseOrderInclude;

const warehouseMergeOrderInclude = {
    ...warehouseOrderInclude,
    _count: { select: { departmentOrders: true, packingSessions: true, pallets: true, packages: true } },
} satisfies Prisma.WarehouseOrderInclude;

export type WarehouseOrderForMerge = Prisma.WarehouseOrderGetPayload<{
    include: typeof warehouseMergeOrderInclude;
}>;

export type WarehouseOrderWithDetails = Prisma.WarehouseOrderGetPayload<{
    include: typeof warehouseOrderInclude;
}>;

type AddWarehouseOrderItemResult = {
    order: WarehouseOrderWithDetails;
    changedDepartmentOrderItems: Array<{ orderId: number; itemId: number }>;
};

export type SmallOrderTransportResult =
    | { reason: 'order_status_changed' }
    | { reason: 'no_packages' }
    | { reason: 'missing_package_weights' }
    | { reason: 'missing_print_client' }
    | { reason: 'unassigned_collected_items' }
    | { reason: 'pending_department_orders' }
    | { reason: 'incomplete_packages' }
    | { reason: 'inactive_print_client' }
    | { order: WarehouseOrderWithDetails };

export type WarehouseOrderProduct = Pick<Product, 'id' | 'skuCode' | 'model'> & {
    department: Pick<Department, 'id' | 'slug'>;
};

export type WarehouseImportProduct = WarehouseOrderProduct & {
    department: Pick<Department, 'id' | 'slug' | 'name' | 'shortcut'>;
};

export class WarehouseOrdersRepository {
    async findOrders(query: GetWarehouseOrdersQuery): Promise<WarehouseOrderWithDetails[]> {
        return prisma.warehouseOrder.findMany({
            where: {
                archivedAt: query.isArchived ? { not: null } : null,
                workflowStatus: query.status
                    ? {
                        scope: warehouseOrderStatusScope,
                        code: query.status,
                    }
                    : undefined,
            },
            include: warehouseOrderInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
    }

    async findOrderById(id: number, transaction: Prisma.TransactionClient = prisma): Promise<WarehouseOrderWithDetails | null> {
        return transaction.warehouseOrder.findUnique({
            where: { id },
            include: warehouseOrderInclude,
        });
    }

    async findItemStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: warehouseItemStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findOrderStatusByCode(code: string, transaction: Prisma.TransactionClient = prisma): Promise<WorkflowStatus | null> {
        return transaction.workflowStatus.findFirst({
            where: {
                scope: warehouseOrderStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findItemStatusByCode(code: string, transaction: Prisma.TransactionClient = prisma): Promise<WorkflowStatus | null> {
        return transaction.workflowStatus.findFirst({
            where: {
                scope: warehouseItemStatusScope,
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findPackageStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: 'warehouse_package',
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findPrintJobStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: 'print_job',
                code,
                active: true,
                departmentId: null,
            },
        });
    }

    async findDepartmentOrderStatusByCode(code: string, transaction: Prisma.TransactionClient = prisma): Promise<WorkflowStatus | null> {
        return transaction.workflowStatus.findFirst({ where: { scope: 'department_order', code, active: true, departmentId: null } });
    }

    async findTerminalDepartmentOrderStatus(departmentId: number): Promise<WorkflowStatus | null> {
        const departmentStatus = await prisma.workflowStatus.findFirst({
            where: {
                scope: 'department_order',
                active: true,
                isTerminal: true,
                departmentId,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        if (departmentStatus) return departmentStatus;

        return prisma.workflowStatus.findFirst({
            where: {
                scope: 'department_order',
                active: true,
                isTerminal: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findDepartmentItemStatusByCode(
        code: string,
        departmentId: number,
    ): Promise<WorkflowStatus | null> {
        const departmentStatus = await prisma.workflowStatus.findFirst({
            where: {
                scope: 'department_item',
                code,
                active: true,
                departmentId,
            },
            orderBy: { id: 'asc' },
        });
        if (departmentStatus) return departmentStatus;

        return prisma.workflowStatus.findFirst({
            where: {
                scope: 'department_item',
                code,
                active: true,
                departmentId: null,
            },
            orderBy: { id: 'asc' },
        });
    }

    async findTerminalDepartmentItemStatus(
        departmentId: number,
    ): Promise<WorkflowStatus | null> {
        const departmentStatus = await prisma.workflowStatus.findFirst({
            where: {
                scope: 'department_item',
                active: true,
                isTerminal: true,
                departmentId,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        if (departmentStatus) return departmentStatus;

        return prisma.workflowStatus.findFirst({
            where: {
                scope: 'department_item',
                active: true,
                isTerminal: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findLaserStatusByCode(code: string, transaction: Prisma.TransactionClient = prisma): Promise<WorkflowStatus | null> {
        return transaction.workflowStatus.findFirst({ where: { scope: 'laser', code, active: true, departmentId: null } });
    }

    async findPalletStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: { scope: palletStatusScope, code, active: true, departmentId: null },
        });
    }

    async orderNumberExists(orderNumber: string): Promise<boolean> {
        const order = await prisma.warehouseOrder.findUnique({
            where: { orderNumber },
            select: { id: true },
        });

        return Boolean(order);
    }

    async countOrdersByContractor(contractorId: number): Promise<number> {
        return prisma.warehouseOrder.count({
            where: {
                contractorId,
            },
        });
    }

    async countInternalOrders(): Promise<number> {
        return prisma.warehouseOrder.count({
            where: { orderType: warehouseOrderTypes.internal },
        });
    }

    async findProductById(id: number): Promise<WarehouseOrderProduct | null> {
        return prisma.product.findUnique({
            where: { id },
            select: {
                id: true,
                skuCode: true,
                model: true,
                department: {
                    select: { id: true, slug: true },
                },
            },
        });
    }

    async findProductBySkuCode(skuCode: string): Promise<WarehouseOrderProduct | null> {
        return prisma.product.findFirst({
            where: {
                skuCode: {
                    equals: skuCode,
                    mode: 'insensitive',
                },
            },
            select: {
                id: true,
                skuCode: true,
                model: true,
                department: {
                    select: { id: true, slug: true },
                },
            },
        });
    }

    async findProductsBySkuCodes(skuCodes: string[]): Promise<WarehouseImportProduct[]> {
        if (!skuCodes.length) return [];

        return prisma.product.findMany({
            where: { skuCode: { in: skuCodes, mode: 'insensitive' } },
            select: {
                id: true,
                skuCode: true,
                model: true,
                department: {
                    select: { id: true, slug: true, name: true, shortcut: true },
                },
            },
        });
    }

    async findActiveDepartments() {
        return prisma.department.findMany({
            where: { active: 1 },
            select: { id: true, slug: true, name: true, shortcut: true },
        });
    }

    async findContractorById(id: number) {
        return prisma.orderContractor.findFirst({
            where: { id, active: true },
            select: { id: true, name: true },
        });
    }

    async createImportedOrder(input: {
        contractorId: number | null;
        orderNumber: string;
        orderType: CreateWarehouseOrderRequest['orderType'];
        dateTo: Date;
        noContainers: boolean | null;
        invertedPacking: boolean;
        createdBy: number | null;
        orderStatusId: number;
        itemStatusId: number;
        departmentOrderStatusId: number | null;
        laserStatusId: number | null;
        items: Array<{
            skuCode: string;
            quantity: number;
            sortOrder: number;
            productId: number | null;
            productDefinition: { departmentId: number; model: string } | null;
        }>;
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const createdProductIds = new Map<string, number>();

            for (const item of input.items) {
                if (item.productId || !item.productDefinition) continue;

                const product = await transaction.product.create({
                    data: {
                        skuCode: item.skuCode,
                        departmentId: item.productDefinition.departmentId,
                        model: item.productDefinition.model,
                    },
                    select: { id: true },
                });
                createdProductIds.set(item.skuCode, product.id);
            }

            const order = await transaction.warehouseOrder.create({
                data: {
                    orderNumber: input.orderNumber,
                    contractorId: input.contractorId,
                    orderType: input.orderType,
                    dateTo: input.dateTo,
                    noContainers: input.noContainers,
                    invertedPacking: input.invertedPacking,
                    distributedAt: input.orderType === warehouseOrderTypes.internal ? new Date() : null,
                    createdBy: input.createdBy,
                    statusId: input.orderStatusId,
                    items: {
                        create: input.items.map((item) => ({
                            productId: item.productId ?? createdProductIds.get(item.skuCode)!,
                            quantity: item.quantity,
                            statusId: input.itemStatusId,
                            sortOrder: item.sortOrder,
                        })),
                    },
                },
                select: { id: true },
            });

            if (input.orderType === warehouseOrderTypes.internal) {
                const warehouseItems = await transaction.warehouseOrderItem.findMany({
                    where: { warehouseOrderId: order.id },
                    select: {
                        id: true,
                        productId: true,
                        quantity: true,
                        sortOrder: true,
                        product: { select: { departmentId: true, department: { select: { slug: true } } } },
                    },
                });
                const itemsByDepartment = new Map<number, typeof warehouseItems>();

                for (const item of warehouseItems) {
                    const items = itemsByDepartment.get(item.product.departmentId) ?? [];
                    items.push(item);
                    itemsByDepartment.set(item.product.departmentId, items);
                }

                for (const [departmentId, items] of itemsByDepartment) {
                    await transaction.order.create({
                        data: {
                            departmentId,
                            sourceWarehouseOrderId: order.id,
                            statusId: input.departmentOrderStatusId!,
                            type: 'standard',
                            name: `${input.orderNumber}-${items[0]!.product.department.slug}`,
                            contractorId: input.contractorId,
                            items: {
                                create: items.map((item) => ({
                                    productId: item.productId,
                                    sourceWarehouseOrderItemId: item.id,
                                    quantity: item.quantity,
                                    laserStatusId: input.laserStatusId!,
                                    sortOrder: item.sortOrder,
                                })),
                            },
                        },
                    });
                }
            }

            return transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: order.id },
                include: warehouseOrderInclude,
            });
        });
    }

    async addItem(input: {
        orderId: number;
        expectedOrderStatusId: number;
        productId: number;
        quantity: number;
        warehouseItemStatusId: number;
        palletId: number | null;
        packageId: number | null;
        departmentOrderStatusId: number | null;
        departmentItemStatusId: number | null;
        laserStatusId: number | null;
        departmentOrderIsTerminal: boolean | null;
        resetOrderStatusId: number | null;
        resetVirtualPackageStatusId?: number;
    }): Promise<AddWarehouseOrderItemResult | 'order_status_changed' | 'department_ready'> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, input.orderId);
            const order = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                select: { orderNumber: true, contractorId: true, dateTo: true, statusId: true },
            });
            if (order.statusId !== input.expectedOrderStatusId) return 'order_status_changed';
            const product = await transaction.product.findUniqueOrThrow({
                where: { id: input.productId },
                select: { departmentId: true, department: { select: { slug: true } } },
            });
            const sendsToProduction = input.departmentOrderIsTerminal === false;
            if (sendsToProduction) {
                const readyDepartmentOrder = await transaction.order.findFirst({
                    where: {
                        sourceWarehouseOrderId: input.orderId,
                        departmentId: product.departmentId,
                        workflowStatus: { isTerminal: true },
                    },
                    select: { id: true },
                });
                if (readyDepartmentOrder) return 'department_ready';
            }
            const lastItem = await transaction.warehouseOrderItem.findFirst({
                where: { warehouseOrderId: input.orderId },
                orderBy: [{ sortOrder: 'desc' }, { id: 'desc' }],
                select: { sortOrder: true },
            });
            if (input.resetOrderStatusId) {
                await transaction.warehouseOrder.update({
                    where: { id: input.orderId },
                    data: { statusId: input.resetOrderStatusId, readyAt: null },
                });
            }
            if (input.resetVirtualPackageStatusId !== undefined) {
                await transaction.warehouseOrderPackage.update({
                    where: { warehouseOrderId_name: { warehouseOrderId: input.orderId, name: virtualWarehousePackageName } },
                    data: { statusId: input.resetVirtualPackageStatusId },
                });
            }
            const mergeTarget = await transaction.warehouseOrderItem.findFirst({
                where: {
                    warehouseOrderId: input.orderId,
                    productId: input.productId,
                    statusId: input.warehouseItemStatusId,
                    palletId: input.palletId,
                    packageId: input.packageId,
                    ...(input.departmentOrderIsTerminal !== null
                        ? {
                            departmentOrderItems: {
                                some: {
                                    order: {
                                        workflowStatus: {
                                            isTerminal: input.departmentOrderIsTerminal,
                                        },
                                    },
                                },
                            },
                        }
                        : {}),
                },
                include: {
                    departmentOrderItems: {
                        where: input.departmentOrderIsTerminal === null
                            ? undefined
                            : {
                                order: {
                                    workflowStatus: {
                                        isTerminal: input.departmentOrderIsTerminal,
                                    },
                                },
                            },
                        select: { id: true, orderId: true },
                    },
                },
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            });
            if (mergeTarget) {
                await transaction.warehouseOrderItem.update({
                    where: { id: mergeTarget.id },
                    data: { quantity: { increment: input.quantity } },
                });
                const departmentOrderItem = mergeTarget.departmentOrderItems[0];
                if (departmentOrderItem) {
                    await transaction.orderItem.update({
                        where: { id: departmentOrderItem.id },
                        data: {
                            quantity: { increment: input.quantity },
                            stockBufferQuantity: sendsToProduction ? { increment: input.quantity } : undefined,
                        },
                    });
                    if (sendsToProduction) await productStockBufferRepository.add(transaction, [input]);
                }
                const updatedOrder = await transaction.warehouseOrder.findUniqueOrThrow({
                    where: { id: input.orderId },
                    include: warehouseOrderInclude,
                });

                return {
                    order: updatedOrder,
                    changedDepartmentOrderItems: departmentOrderItem
                        ? [{ orderId: departmentOrderItem.orderId, itemId: departmentOrderItem.id }]
                        : [],
                };
            }
            const item = await transaction.warehouseOrderItem.create({
                data: {
                    warehouseOrderId: input.orderId,
                    productId: input.productId,
                    quantity: input.quantity,
                    statusId: input.warehouseItemStatusId,
                    palletId: input.palletId,
                    packageId: input.packageId,
                    sortOrder: (lastItem?.sortOrder ?? -1) + 1,
                },
            });

            if (
                input.departmentOrderStatusId &&
                input.laserStatusId &&
                input.departmentOrderIsTerminal !== null
            ) {
                let departmentOrder = await transaction.order.findFirst({
                    where: {
                        sourceWarehouseOrderId: input.orderId,
                        departmentId: product.departmentId,
                        isArchived: false,
                        workflowStatus: { isTerminal: input.departmentOrderIsTerminal },
                    },
                    select: { id: true },
                });
                if (!departmentOrder) {
                    departmentOrder = await transaction.order.create({
                        data: {
                            departmentId: product.departmentId,
                            sourceWarehouseOrderId: input.orderId,
                            statusId: input.departmentOrderStatusId,
                            type: 'standard',
                            name: `${order.orderNumber}-${product.department.slug}`,
                            contractorId: order.contractorId,
                            dateTo: order.dateTo,
                        },
                        select: { id: true },
                    });
                }
                const departmentOrderItem = await transaction.orderItem.create({
                    data: {
                        orderId: departmentOrder.id,
                        productId: input.productId,
                        sourceWarehouseOrderItemId: item.id,
                        quantity: input.quantity,
                        stockBufferQuantity: sendsToProduction ? input.quantity : 0,
                        statusId: input.departmentItemStatusId,
                        laserStatusId: input.laserStatusId,
                        finishedAt: input.departmentItemStatusId ? new Date() : null,
                        sortOrder: item.sortOrder,
                    },
                });
                if (sendsToProduction) await productStockBufferRepository.add(transaction, [input]);
                const updatedOrder = await transaction.warehouseOrder.findUniqueOrThrow({
                    where: { id: input.orderId },
                    include: warehouseOrderInclude,
                });

                return {
                    order: updatedOrder,
                    changedDepartmentOrderItems: [{ orderId: departmentOrder.id, itemId: departmentOrderItem.id }],
                };
            }

            return {
                order: await transaction.warehouseOrder.findUniqueOrThrow({
                    where: { id: input.orderId },
                    include: warehouseOrderInclude,
                }),
                changedDepartmentOrderItems: [],
            };
        });
    }

    async createOrder(input: {
        data: CreateWarehouseOrderRequest;
        orderNumber: string;
        orderStatusId: number;
        itemStatusId: number;
        createdBy: number | null;
        products: WarehouseOrderProduct[];
    }): Promise<WarehouseOrderWithDetails> {
        const order = await prisma.warehouseOrder.create({
            data: {
                orderNumber: input.orderNumber,
                contractorId: input.data.contractorId,
                orderType: input.data.orderType,
                dateTo: input.data.dateTo,
                noContainers: input.data.noContainers,
                invertedPacking: input.data.invertedPacking,
                createdBy: input.createdBy,
                statusId: input.orderStatusId,
                items: {
                    create: input.products.map((product, index) => ({
                        productId: product.id,
                        quantity: input.data.items[index]!.quantity,
                        statusId: input.itemStatusId,
                        sortOrder: index,
                    })),
                },
            },
            select: { id: true },
        });

        return prisma.warehouseOrder.findUniqueOrThrow({
            where: { id: order.id },
            include: warehouseOrderInclude,
        });
    }

    async createInternalOrder(input: {
        data: CreateWarehouseOrderRequest;
        orderNumber: string;
        orderStatusId: number;
        itemStatusId: number;
        departmentOrderStatusId: number;
        laserStatusId: number;
        createdBy: number | null;
        products: WarehouseOrderProduct[];
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const order = await transaction.warehouseOrder.create({
                data: {
                    orderNumber: input.orderNumber,
                    contractorId: input.data.contractorId ?? null,
                    orderType: warehouseOrderTypes.internal,
                    statusId: input.orderStatusId,
                    distributedAt: new Date(),
                    createdBy: input.createdBy,
                },
                select: { id: true },
            });
            const warehouseItems = await Promise.all(input.products.map((product, index) =>
                transaction.warehouseOrderItem.create({
                    data: {
                        warehouseOrderId: order.id,
                        productId: product.id,
                        quantity: input.data.items[index]!.quantity,
                        statusId: input.itemStatusId,
                        sortOrder: index,
                    },
                    select: {
                        id: true,
                        productId: true,
                        quantity: true,
                        sortOrder: true,
                    },
                }),
            ));
            const productById = new Map(input.products.map((product) => [product.id, product]));
            const itemsByDepartment = new Map<number, typeof warehouseItems>();

            for (const item of warehouseItems) {
                const product = productById.get(item.productId)!;
                const items = itemsByDepartment.get(product.department.id) ?? [];
                items.push(item);
                itemsByDepartment.set(product.department.id, items);
            }

            for (const [departmentId, items] of itemsByDepartment) {
                const product = productById.get(items[0]!.productId)!;
                await transaction.order.create({
                    data: {
                        departmentId,
                        sourceWarehouseOrderId: order.id,
                        statusId: input.departmentOrderStatusId,
                        type: 'standard',
                        name: `${input.orderNumber}-${product.department.slug}`,
                        contractorId: input.data.contractorId ?? null,
                        items: {
                            create: items.map((item) => ({
                                productId: item.productId,
                                sourceWarehouseOrderItemId: item.id,
                                quantity: item.quantity,
                                laserStatusId: input.laserStatusId,
                                sortOrder: item.sortOrder,
                            })),
                        },
                    },
                });
            }

            return transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: order.id },
                include: warehouseOrderInclude,
            });
        });
    }

    async withMergeTransaction<T>(
        targetOrderId: number,
        sourceOrderId: number,
        operation: (transaction: Prisma.TransactionClient) => Promise<T>,
    ): Promise<T> {
        return prisma.$transaction(async (transaction) => {
            // Every merge locks orders in the same order, including reverse requests.
            for (const orderId of [targetOrderId, sourceOrderId].sort((left, right) => left - right)) {
                await lockWarehouseOrder(transaction, orderId);
                await transaction.$queryRaw`SELECT id FROM warehouse_orders WHERE id = ${orderId} FOR UPDATE`;
            }
            return operation(transaction);
        }, { maxWait: 10_000, timeout: 30_000 });
    }

    async findOrderForMerge(id: number, transaction: Prisma.TransactionClient): Promise<WarehouseOrderForMerge | null> {
        return transaction.warehouseOrder.findUnique({
            where: { id },
            include: warehouseMergeOrderInclude,
        });
    }

    async mergeOrders(
        targetOrderId: number,
        sourceOrderId: number,
        items: Array<{ id: number; quantity: number; sortOrder: number }>,
        transaction: Prisma.TransactionClient,
        noContainers: boolean | null,
    ): Promise<WarehouseOrderWithDetails> {
        for (const item of items) {
            await transaction.warehouseOrderItem.update({
                where: { id: item.id },
                data: { warehouseOrderId: targetOrderId, quantity: item.quantity, sortOrder: item.sortOrder },
            });
        }
        await transaction.warehouseOrderItem.deleteMany({
            where: {
                warehouseOrderId: { in: [targetOrderId, sourceOrderId] },
                id: { notIn: items.map((item) => item.id) },
            },
        });
        await transaction.warehouseOrder.delete({ where: { id: sourceOrderId } });
        return transaction.warehouseOrder.update({
            where: { id: targetOrderId },
            data: { updatedAt: new Date(), noContainers },
            include: warehouseOrderInclude,
        });
    }

    async deleteOrderWithDependencies(orderId: number): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, orderId);
            await productStockBufferRepository.release(transaction, { order: { sourceWarehouseOrderId: orderId } });
            await transaction.order.deleteMany({
                where: { sourceWarehouseOrderId: orderId },
            });
            await transaction.warehouseOrder.delete({ where: { id: orderId } });
        });
    }

    async startCollection(input: {
        orderId: number;
        collectingStatusId: number;
        createSession: boolean;
        userId: number | null;
        noContainers: boolean;
        invertedPacking: boolean;
        collectedItemStatusId: number | null;
        virtualPalletStatusId: number | null;
        virtualPackageStatusId?: number;
    }): Promise<WarehouseOrderWithDetails | null> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, input.orderId);
            const currentOrder = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                select: {
                    packingStartedAt: true,
                    noContainers: true,
                    invertedPacking: true,
                    workflowStatus: { select: { code: true } },
                },
            });
            const currentStatus = currentOrder.workflowStatus.code;
            if (currentStatus !== warehouseOrderStatusCodes.readyForCollection && currentStatus !== warehouseOrderStatusCodes.collecting) {
                return null;
            }
            const isFirstCollection = !currentOrder.packingStartedAt;
            const containerModeLocked = currentOrder.noContainers !== null || !isFirstCollection;
            if ((containerModeLocked && (currentOrder.noContainers ?? false) !== input.noContainers) ||
                (!isFirstCollection && currentOrder.invertedPacking !== input.invertedPacking)) {
                return null;
            }
            if (input.virtualPackageStatusId !== undefined) {
                await transaction.warehouseOrderPackage.upsert({
                    where: { warehouseOrderId_name: { warehouseOrderId: input.orderId, name: virtualWarehousePackageName } },
                    create: {
                        warehouseOrderId: input.orderId,
                        name: virtualWarehousePackageName,
                        statusId: input.virtualPackageStatusId,
                        sortOrder: 0,
                    },
                    update: {},
                });
            }
            let virtualPalletId: number | null = null;
            if (input.virtualPalletStatusId !== null) {
                const virtualPallet = await transaction.pallet.findFirst({
                    where: { warehouseOrderId: input.orderId, ownerDepartmentId: null, name: 'M01' },
                    select: { id: true },
                });
                if (virtualPallet) {
                    virtualPalletId = virtualPallet.id;
                } else {
                    const createdPallet = await transaction.pallet.create({
                        data: {
                            warehouseOrderId: input.orderId,
                            name: 'M01',
                            statusId: input.virtualPalletStatusId,
                            sortOrder: 0,
                        },
                        select: { id: true },
                    });
                    virtualPalletId = createdPallet.id;
                }
            }
            await transaction.warehouseOrder.update({
                where: { id: input.orderId },
                data: {
                    statusId: input.collectingStatusId,
                    packingStartedAt: currentOrder.packingStartedAt ?? new Date(),
                    noContainers: isFirstCollection ? input.noContainers : undefined,
                    invertedPacking: isFirstCollection ? input.invertedPacking : undefined,
                },
            });
            if (isFirstCollection && input.invertedPacking && virtualPalletId && input.collectedItemStatusId) {
                await transaction.warehouseOrderItem.updateMany({
                    where: { warehouseOrderId: input.orderId },
                    data: { statusId: input.collectedItemStatusId, palletId: virtualPalletId },
                });
            }
            if (input.createSession && input.userId) {
                const activeSession = await transaction.warehouseOrderPackingSession.findFirst({
                    where: { warehouseOrderId: input.orderId, userId: input.userId, endedAt: null },
                    select: { id: true },
                });
                if (!activeSession) {
                    await transaction.warehouseOrderPackingSession.create({
                        data: { warehouseOrderId: input.orderId, userId: input.userId },
                    });
                }
            }
            return transaction.warehouseOrder.findUniqueOrThrow({ where: { id: input.orderId }, include: warehouseOrderInclude });
        });
    }

    async withCollectionTransaction<T>(
        orderId: number,
        operation: (transaction: Prisma.TransactionClient) => Promise<T>,
    ): Promise<T> {
        return prisma.$transaction(async (transaction) => {
            await lockWarehouseOrder(transaction, orderId);
            return operation(transaction);
        }, { maxWait: 10_000, timeout: 30_000 });
    }

    async finishCollectionSession(input: {
        orderId: number;
        userId: number | null;
        force: boolean;
    }, transaction: Prisma.TransactionClient): Promise<number | null> {
        const { count } = await transaction.warehouseOrderPackingSession.updateMany({
            where: {
                warehouseOrderId: input.orderId,
                endedAt: null,
                userId: input.force ? undefined : input.userId!,
            },
            data: { endedAt: new Date() },
        });
        if (!input.force && !count) return null;

        return transaction.warehouseOrderPackingSession.count({
            where: { warehouseOrderId: input.orderId, endedAt: null },
        });
    }

    async distributeUncollectedItems(input: {
        orderId: number;
        orderStatusId: number;
        warehouseItemStatusId: number;
        departmentOrderStatusId: number;
        laserStatusId: number;
        contractorId: number | null;
        dateTo: Date | null;
        departmentOrders: Array<{
            departmentId: number;
            name: string;
            warehouseItemIds: number[];
        }>;
    }, transaction: Prisma.TransactionClient) {
        const dispatchedItems: Array<{ productId: number; quantity: number }> = [];
        for (const departmentOrder of input.departmentOrders) {
            const items = await transaction.warehouseOrderItem.updateManyAndReturn({
                where: {
                    warehouseOrderId: input.orderId,
                    id: { in: departmentOrder.warehouseItemIds },
                    workflowStatus: { code: warehouseItemStatusCodes.notCollected },
                    departmentOrderItems: { none: {} },
                },
                data: { statusId: input.warehouseItemStatusId },
                select: { id: true, productId: true, quantity: true, sortOrder: true },
            });
            if (!items.length) continue;

            const existingOrder = await transaction.order.findFirst({
                where: {
                    sourceWarehouseOrderId: input.orderId,
                    departmentId: departmentOrder.departmentId,
                    isArchived: false,
                    workflowStatus: { isTerminal: false },
                },
                select: { id: true },
            });
            const targetOrder = existingOrder ?? await transaction.order.create({
                data: {
                    departmentId: departmentOrder.departmentId,
                    sourceWarehouseOrderId: input.orderId,
                    statusId: input.departmentOrderStatusId,
                    type: 'standard',
                    name: departmentOrder.name,
                    contractorId: input.contractorId,
                    dateTo: input.dateTo,
                },
                select: { id: true },
            });
            await transaction.orderItem.createMany({
                data: items.map((item) => ({
                    orderId: targetOrder.id,
                    productId: item.productId,
                    sourceWarehouseOrderItemId: item.id,
                    quantity: item.quantity,
                    stockBufferQuantity: item.quantity,
                    laserStatusId: input.laserStatusId,
                    sortOrder: item.sortOrder,
                })),
            });
            dispatchedItems.push(...items);
        }
        await this.subtractCollectedStock(input.orderId, transaction);
        await productStockBufferRepository.add(transaction, dispatchedItems);
        const order = await transaction.warehouseOrder.update({
            where: { id: input.orderId },
            data: { statusId: input.orderStatusId, distributedAt: new Date() },
            include: warehouseOrderInclude,
        });
        return { order, dispatchedItems };
    }

    async markSmallOrderReadyForTransport(input: {
        orderId: number;
        packages: Array<{ packageId: number; manualWeightKg: number }>;
        waitingOrderStatusId: number;
        packagePreparation?: {
            printClientId: number;
            readyPackageStatusId: number;
            pendingPrintStatusId: number;
        };
    }): Promise<SmallOrderTransportResult> {
        return this.withCollectionTransaction<SmallOrderTransportResult>(input.orderId, async (transaction) => {
            const order = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                include: {
                    workflowStatus: true,
                    packages: { include: { items: true, workflowStatus: true } },
                    items: { include: { workflowStatus: true } },
                },
            });
            if (order.workflowStatus.code !== warehouseOrderStatusCodes.inProductionShortages) {
                return { reason: 'order_status_changed' };
            }
            if (!order.packages.length) {
                return { reason: 'no_packages' };
            }
            if (order.items.some(
                (item) => item.workflowStatus.code === warehouseItemStatusCodes.collected && !item.packageId,
            )) {
                return { reason: 'unassigned_collected_items' };
            }
            const pendingDepartmentOrders = await transaction.order.count({
                where: {
                    sourceWarehouseOrderId: input.orderId,
                    isArchived: false,
                    workflowStatus: { isTerminal: false },
                },
            });
            if (pendingDepartmentOrders) {
                return { reason: 'pending_department_orders' };
            }
            const packagesToPrepare = order.packages.filter(
                (warehousePackage) => warehousePackage.workflowStatus.code !== warehousePackageStatusCodes.ready,
            );
            if (order.packages.some((warehousePackage) => !warehousePackage.items.length)) {
                return { reason: 'incomplete_packages' };
            }
            if (packagesToPrepare.length) {
                const preparation = input.packagePreparation;
                if (!preparation) return { reason: 'missing_print_client' };

                const submittedWeights = new Map(input.packages.map(({ packageId, manualWeightKg }) => [packageId, manualWeightKg]));
                if (packagesToPrepare.some((warehousePackage) => !submittedWeights.has(warehousePackage.id))) {
                    return { reason: 'missing_package_weights' };
                }
                if (packagesToPrepare.some((warehousePackage) => !warehousePackage.labelPath)) {
                    return { reason: 'incomplete_packages' };
                }
                const printClient = await transaction.printClient.findFirst({
                    where: { id: preparation.printClientId, warehouseId: { not: null }, active: 1 },
                    select: { id: true },
                });
                if (!printClient) return { reason: 'inactive_print_client' };

                for (const warehousePackage of packagesToPrepare) {
                    const printJobId = warehousePackage.printJobId ?? (await transaction.printJob.create({
                        data: {
                            printClientId: printClient.id,
                            productName: `Etykieta ${order.orderNumber} ${warehousePackage.name}`,
                            filePath: warehousePackage.labelPath!,
                            quantity: 1,
                            isColor: 0,
                            printSize: printSizes.medium,
                            statusId: preparation.pendingPrintStatusId,
                        },
                        select: { id: true },
                    })).id;
                    await transaction.warehouseOrderPackage.update({
                        where: { id: warehousePackage.id },
                        data: {
                            printJobId,
                            weightKg: submittedWeights.get(warehousePackage.id)!,
                            statusId: preparation.readyPackageStatusId,
                        },
                    });
                }
            }
            const updatedOrder = await transaction.warehouseOrder.update({
                where: { id: input.orderId },
                data: { statusId: input.waitingOrderStatusId, readyAt: new Date() },
                include: warehouseOrderInclude,
            });
            return { order: updatedOrder };
        });
    }

    async setReadyForCollection(input: {
        orderId: number;
        statusId: number;
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.warehouseOrder.update({
            where: { id: input.orderId },
            data: {
                statusId: input.statusId,
                readyAt: undefined,
                archivedAt: undefined,
            },
            include: warehouseOrderInclude,
        });
    }

    async completeCollectionWithoutShortages(orderId: number, statusId: number, transaction: Prisma.TransactionClient): Promise<WarehouseOrderWithDetails> {
        await this.subtractCollectedStock(orderId, transaction);
        return transaction.warehouseOrder.update({
            where: { id: orderId },
            data: { statusId },
            include: warehouseOrderInclude,
        });
    }

    private async subtractCollectedStock(orderId: number, transaction: Prisma.TransactionClient): Promise<void> {
        const products = await transaction.warehouseOrderItem.groupBy({
            by: ['productId'],
            where: { warehouseOrderId: orderId, workflowStatus: { code: warehouseItemStatusCodes.collected } },
            _sum: { quantity: true },
            orderBy: { productId: 'asc' },
        });

        for (const { productId, _sum } of products) {
            const quantity = _sum.quantity ?? 0;
            await transaction.product.updateMany({
                where: { id: productId, currentStock: null },
                data: { currentStock: 0 },
            });
            await transaction.product.update({
                where: { id: productId },
                data: { currentStock: { decrement: quantity } },
                select: { id: true },
            });
        }
    }

    async prepareVirtualPackageTransport(input: {
        orderId: number;
        readyPackageStatusId: number;
        waitingOrderStatusId: number;
    }, transaction: Prisma.TransactionClient): Promise<WarehouseOrderWithDetails> {
        const warehousePackage = await transaction.warehouseOrderPackage.update({
            where: { warehouseOrderId_name: { warehouseOrderId: input.orderId, name: virtualWarehousePackageName } },
            data: { statusId: input.readyPackageStatusId },
        });
        await transaction.warehouseOrderItem.updateMany({
            where: { warehouseOrderId: input.orderId },
            data: { packageId: warehousePackage.id },
        });
        return transaction.warehouseOrder.update({
            where: { id: input.orderId },
            data: { statusId: input.waitingOrderStatusId, readyAt: new Date() },
            include: warehouseOrderInclude,
        });
    }

    async shipOrder(input: {
        orderId: number;
        shippedStatusId: number;
    }, transaction?: Prisma.TransactionClient): Promise<WarehouseOrderWithDetails> {
        const archivedAt = new Date();

        const ship = async (transaction: Prisma.TransactionClient) => {
            await transaction.warehouseOrder.update({
                where: { id: input.orderId },
                data: {
                    statusId: input.shippedStatusId,
                    archivedAt,
                },
            });

            await transaction.order.updateMany({
                where: { sourceWarehouseOrderId: input.orderId },
                data: { isArchived: true },
            });

            return transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                include: warehouseOrderInclude,
            });
        };
        return transaction ? ship(transaction) : prisma.$transaction(ship);
    }

}
