import type { Department, Prisma, Product, WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import {
    warehouseItemStatusScope,
    warehouseOrderStatusCodes,
    warehouseOrderStatusScope,
} from '../constants/warehouse.const.js';
import type {
    CreateWarehouseOrderRequest,
    GetWarehouseOrdersQuery,
} from '../types/warehouseOrders.request.types.js';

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

export type WarehouseOrderProduct = Pick<Product, 'id' | 'skuCode' | 'model'>;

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

    async findOrderStatuses(): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: warehouseOrderStatusScope,
                active: true,
                departmentId: null,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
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

    async findProductById(id: number): Promise<WarehouseOrderProduct | null> {
        return prisma.product.findUnique({
            where: { id },
            select: {
                id: true,
                skuCode: true,
                model: true,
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
        company: string;
        orderNumber: string;
        orderType: CreateWarehouseOrderRequest['orderType'];
        dateTo: Date | null;
        noPallets: boolean;
        invertedPacking: boolean;
        createdBy: number | null;
        orderStatusId: number;
        itemStatusId: number;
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
                    dateTo: input.orderType === 'SMALL' ? null : input.dateTo,
                    noPallets: input.noPallets,
                    invertedPacking: input.invertedPacking,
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

            return transaction.warehouseOrder.findUniqueOrThrow({
                where: { id: order.id },
                include: warehouseOrderInclude,
            });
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
                dateTo: input.data.orderType === 'SMALL' ? null : input.data.dateTo ?? null,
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

    async deleteOrder(id: number): Promise<void> {
        await prisma.warehouseOrder.delete({ where: { id } });
    }

    async updateOrderStatus(input: {
        orderId: number;
        statusId: number;
        statusCode: string;
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.warehouseOrder.update({
            where: { id: input.orderId },
            data: {
                statusId: input.statusId,
                readyAt: input.statusCode === warehouseOrderStatusCodes.waitingForTransport
                    ? new Date()
                    : undefined,
                archivedAt: input.statusCode === warehouseOrderStatusCodes.shipped
                    ? new Date()
                    : undefined,
            },
            include: warehouseOrderInclude,
        });
    }

    async archiveOrder(input: {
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

    async restoreOrder(input: {
        orderId: number;
        archivedAt: Date | null;
        activeStatusId: number;
        terminalShortageStatusIds: number[];
    }): Promise<WarehouseOrderWithDetails> {
        return prisma.$transaction(async (transaction) => {
            await transaction.warehouseOrder.update({
                where: { id: input.orderId },
                data: {
                    statusId: input.activeStatusId,
                    archivedAt: null,
                },
            });

            await transaction.order.updateMany({
                where: { sourceWarehouseOrderId: input.orderId },
                data: { isArchived: false },
            });

            if (input.archivedAt) {
                await transaction.brakiShortage.updateMany({
                    where: {
                        sourceWarehouseOrderId: input.orderId,
                        isArchived: true,
                        archivedAt: input.archivedAt,
                        statusId: input.terminalShortageStatusIds.length
                            ? { notIn: input.terminalShortageStatusIds }
                            : undefined,
                    },
                    data: {
                        isArchived: false,
                        archivedAt: null,
                    },
                });
            }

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
