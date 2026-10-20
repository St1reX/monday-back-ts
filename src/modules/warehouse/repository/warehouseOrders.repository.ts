import type { Department, Prisma, Product, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    warehouseItemStatusScope,
    warehouseOrderTypes,
    warehouseOrderStatusCodes,
    warehouseOrderStatusScope,
} from '../constants/warehouse.const.js';
import { palletStatusScope } from '../../pallets/constants/pallets.const.js';
import { printJobStatusCodes, printJobStatusScope, printSizes } from '../../print-jobs/constants/printJobs.const.js';
import type {
    CreateWarehouseOrderRequest,
    GetWarehouseOrdersQuery,
} from '../types/requests/warehouseOrders.request.types.js';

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
        select: {
            workflowStatus: {
                select: {
                    code: true,
                },
            },
        },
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

export type WarehouseOrderWithDetails = Prisma.WarehouseOrderGetPayload<{
    include: typeof warehouseOrderInclude;
}>;

export type AddWarehouseOrderItemResult = {
    order: WarehouseOrderWithDetails;
    changedDepartmentOrderItems: Array<{ orderId: number; itemId: number }>;
};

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

    async findOrderById(id: number): Promise<WarehouseOrderWithDetails | null> {
        return prisma.warehouseOrder.findUnique({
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

    async findOrderStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: warehouseOrderStatusScope,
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

    async findDepartmentOrderStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({ where: { scope: 'department_order', code, active: true, departmentId: null } });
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

    async findLaserStatusByCode(code: string): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({ where: { scope: 'laser', code, active: true, departmentId: null } });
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

    async countOrdersByCompany(company: string): Promise<number> {
        return prisma.warehouseOrder.count({
            where: {
                company,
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
        company: string | null;
        orderNumber: string;
        orderType: CreateWarehouseOrderRequest['orderType'];
        dateTo: Date;
        noPallets: boolean;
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
                    company: input.company,
                    orderType: input.orderType,
                    dateTo: input.dateTo,
                    noPallets: input.noPallets,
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
                if (!input.departmentOrderStatusId || !input.laserStatusId) {
                    throw new AppError(
                        ErrorNames.BAD_REQUEST,
                        400,
                        'Brakuje statusów wymaganych do utworzenia zamówienia wewnętrznego.',
                    );
                }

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
                            statusId: input.departmentOrderStatusId,
                            type: 'standard',
                            name: `${input.orderNumber}-${items[0]!.product.department.slug}`,
                            company: input.company,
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
    }): Promise<AddWarehouseOrderItemResult> {
        return prisma.$transaction(async (transaction) => {
            const order = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                select: { orderNumber: true, company: true, dateTo: true },
            });
            const product = await transaction.product.findUniqueOrThrow({
                where: { id: input.productId },
                select: { departmentId: true, department: { select: { slug: true } } },
            });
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
                        data: { quantity: { increment: input.quantity } },
                    });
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
                            company: order.company,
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
                        statusId: input.departmentItemStatusId,
                        laserStatusId: input.laserStatusId,
                        finishedAt: input.departmentItemStatusId ? new Date() : null,
                        sortOrder: item.sortOrder,
                    },
                });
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
                company: input.data.company,
                orderType: input.data.orderType,
                dateTo: input.data.dateTo,
                noPallets: input.data.noPallets,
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
                    company: input.data.company ?? null,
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
                        company: input.data.company ?? null,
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

    async deleteOrderWithDependencies(orderId: number): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            await transaction.brakiShortage.deleteMany({
                where: { sourceWarehouseOrderId: orderId },
            });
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
        noPallets: boolean;
        invertedPacking: boolean;
        collectedItemStatusId: number | null;
        virtualPalletStatusId: number | null;
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const currentOrder = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                select: { packingStartedAt: true },
            });
            const isFirstCollection = !currentOrder.packingStartedAt;
            let virtualPalletId: number | null = null;
            if (input.noPallets) {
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
                            statusId: input.virtualPalletStatusId!,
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
                    noPallets: isFirstCollection ? input.noPallets : undefined,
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

    async finishCollectionSession(input: {
        orderId: number;
        userId: number | null;
        force: boolean;
    }): Promise<{ order: WarehouseOrderWithDetails; pendingSessions: number }> {
        return prisma.$transaction(async (transaction) => {
            if (input.force) {
                await transaction.warehouseOrderPackingSession.updateMany({
                    where: { warehouseOrderId: input.orderId, endedAt: null },
                    data: { endedAt: new Date() },
                });
            } else {
                const session = await transaction.warehouseOrderPackingSession.findFirst({
                    where: { warehouseOrderId: input.orderId, userId: input.userId!, endedAt: null },
                    select: { id: true },
                });
                if (!session) {
                    throw new AppError(
                        ErrorNames.CONFLICT,
                        409,
                        'Nie masz aktywnej sesji zbierania dla tego zamówienia.',
                    );
                }
                await transaction.warehouseOrderPackingSession.update({ where: { id: session.id }, data: { endedAt: new Date() } });
            }
            const pendingSessions = await transaction.warehouseOrderPackingSession.count({ where: { warehouseOrderId: input.orderId, endedAt: null } });
            const order = await transaction.warehouseOrder.findUniqueOrThrow({ where: { id: input.orderId }, include: warehouseOrderInclude });
            return { order, pendingSessions };
        });
    }

    async distributeUncollectedItems(input: {
        orderId: number;
        orderStatusId: number;
        warehouseItemStatusId: number;
        departmentOrderStatusId: number;
        laserStatusId: number;
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const order = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                include: {
                    items: { include: { workflowStatus: true, product: { include: { department: true } } }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
                },
            });
            const missingItems = order.items.filter((item) => item.workflowStatus.code === 'NOT_COLLECTED');
            const itemsByDepartment = new Map<number, typeof missingItems>();
            for (const item of missingItems) {
                const group = itemsByDepartment.get(item.product.departmentId) ?? [];
                group.push(item);
                itemsByDepartment.set(item.product.departmentId, group);
            }
            for (const [departmentId, items] of itemsByDepartment) {
                const department = items[0]!.product.department;
                const name = `${order.orderNumber}-${department.slug}`;
                await transaction.order.upsert({
                    where: { id: (await transaction.order.findFirst({ where: { sourceWarehouseOrderId: order.id, departmentId, isArchived: false }, select: { id: true } }))?.id ?? -1 },
                    create: {
                        departmentId, sourceWarehouseOrderId: order.id, statusId: input.departmentOrderStatusId,
                        type: 'standard', name, company: order.company, dateTo: order.dateTo,
                        items: { create: items.map((item) => ({ productId: item.productId, sourceWarehouseOrderItemId: item.id, quantity: item.quantity, laserStatusId: input.laserStatusId, sortOrder: item.sortOrder })) },
                    },
                    update: {},
                });
            }
            await transaction.warehouseOrderItem.updateMany({ where: { warehouseOrderId: order.id, workflowStatus: { code: 'NOT_COLLECTED' } }, data: { statusId: input.warehouseItemStatusId } });
            await transaction.warehouseOrder.update({ where: { id: order.id }, data: { statusId: input.orderStatusId, distributedAt: new Date() } });
            return transaction.warehouseOrder.findUniqueOrThrow({ where: { id: order.id }, include: warehouseOrderInclude });
        });
    }

    async markSmallOrderReadyForTransport(input: {
        orderId: number;
        packages: Array<{ packageId: number; manualWeightKg: number }>;
        printClientId: number;
    }): Promise<WarehouseOrderWithDetails> {
        const waitingStatus = await this.findOrderStatusByCode(warehouseOrderStatusCodes.waitingForTransport);
        if (!waitingStatus) throw new Error('WAITING_FOR_TRANSPORT_STATUS_NOT_FOUND');
        const packageReadyStatus = await prisma.workflowStatus.findFirst({
            where: { scope: 'warehouse_package', code: 'READY', active: true, departmentId: null },
        });
        if (!packageReadyStatus) throw new Error('WAREHOUSE_PACKAGE_READY_STATUS_NOT_FOUND');
        const pendingPrintStatus = await prisma.workflowStatus.findFirst({
            where: { scope: printJobStatusScope, code: printJobStatusCodes.pending, active: true, departmentId: null },
        });
        if (!pendingPrintStatus) throw new Error('PRINT_JOB_PENDING_STATUS_NOT_FOUND');

        return prisma.$transaction(async (transaction) => {
            const order = await transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                include: { packages: { include: { items: true } }, items: { include: { workflowStatus: true } } },
            });
            const submittedWeights = new Map(input.packages.map((warehousePackage) => [warehousePackage.packageId, warehousePackage.manualWeightKg]));
            if (!order.packages.length || submittedWeights.size !== order.packages.length || order.packages.some((warehousePackage) => !submittedWeights.has(warehousePackage.id))) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj ręczną wagę każdej paczki zamówienia.');
            }
            if (order.items.some((item) => item.workflowStatus.code === 'COLLECTED' && !item.packageId)) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Wszystkie zebrane pozycje muszą być przypisane do paczek.');
            }
            const pendingDepartmentOrders = await transaction.order.count({
                where: {
                    sourceWarehouseOrderId: input.orderId,
                    isArchived: false,
                    workflowStatus: { isTerminal: false },
                },
            });
            if (pendingDepartmentOrders) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Wszystkie zamówienia działowe muszą osiągnąć status terminalny.');
            }
            if (order.packages.some((warehousePackage) => !warehousePackage.items.length || !warehousePackage.labelPath)) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Każda paczka musi zawierać pozycje i mieć wygenerowaną etykietę.');
            }
            const printClient = await transaction.printClient.findFirst({
                where: { id: input.printClientId, warehouseId: { not: null }, active: 1 },
                select: { id: true },
            });
            if (!printClient) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Wybrany klient druku nie jest aktywnym klientem magazynu.');
            }
            if (order.packages.some((warehousePackage) => warehousePackage.printJobId)) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Co najmniej jedna paczka ma już przypisane zadanie druku.');
            }
            await Promise.all(order.packages.map((warehousePackage) => transaction.warehouseOrderPackage.update({
                where: { id: warehousePackage.id },
                data: { weightKg: submittedWeights.get(warehousePackage.id)!, statusId: packageReadyStatus.id },
            })));
            for (const warehousePackage of order.packages) {
                const printJob = await transaction.printJob.create({
                    data: {
                        printClientId: printClient.id,
                        productName: `Etykieta ${order.orderNumber} ${warehousePackage.name}`,
                        filePath: warehousePackage.labelPath!,
                        quantity: 1,
                        isColor: 0,
                        printSize: printSizes.medium,
                        statusId: pendingPrintStatus.id,
                    },
                    select: { id: true },
                });
                await transaction.warehouseOrderPackage.update({
                    where: { id: warehousePackage.id },
                    data: { printJobId: printJob.id },
                });
            }
            await transaction.warehouseOrder.update({ where: { id: input.orderId }, data: { statusId: waitingStatus.id, readyAt: new Date() } });
            return transaction.warehouseOrder.findUniqueOrThrow({ where: { id: input.orderId }, include: warehouseOrderInclude });
        });
    }

    async setReadyForCollection(input: {
        orderId: number;
        statusId: number;
        statusCode: string;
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

    async completeCollectionWithoutShortages(orderId: number, statusId: number): Promise<WarehouseOrderWithDetails> {
        return prisma.warehouseOrder.update({
            where: { id: orderId },
            data: { statusId },
            include: warehouseOrderInclude,
        });
    }

    async shipOrder(input: {
        orderId: number;
        shippedStatusId: number;
        terminalShortageStatusIds: number[];
    }): Promise<WarehouseOrderWithDetails> {
        const archivedAt = new Date();

        return prisma.$transaction(async (transaction) => {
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

            await transaction.brakiShortage.updateMany({
                where: {
                    sourceWarehouseOrderId: input.orderId,
                    isArchived: false,
                    statusId: input.terminalShortageStatusIds.length
                        ? { notIn: input.terminalShortageStatusIds }
                        : undefined,
                },
                data: {
                    isArchived: true,
                    archivedAt,
                },
            });

            return transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: input.orderId },
                include: warehouseOrderInclude,
            });
        });
    }

    async findTerminalShortageStatusIds(): Promise<number[]> {
        const statuses = await prisma.workflowStatus.findMany({
            where: {
                scope: 'shortage',
                isTerminal: true,
            },
            select: { id: true },
        });

        return statuses.map((status) => status.id);
    }

}
