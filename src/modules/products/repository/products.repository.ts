import type { Prisma, Product, ProductDxfFile, ProductManufacturingFile } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddProductRequest,
    GetProductsQuery,
    PatchProductRequest,
} from '../types/requests/products.request.types.js';

type ProductFileCreateData = {
    filePath: string;
    originalName?: string | null;
};

type ProductManufacturingFileCreateData = ProductFileCreateData & {
    mimeType?: string | null;
};

const containerWithProductCountSelect = {
    id: true,
    name: true,
    createdAt: true,
    updatedAt: true,
    _count: {
        select: {
            products: true,
        },
    },
} satisfies Prisma.ContainerSelect;

export type ContainerWithProductCount = Prisma.ContainerGetPayload<{
    select: typeof containerWithProductCountSelect;
}>;

const productInclude = {
    department: {
        select: {
            id: true,
            slug: true,
            name: true,
            shortcut: true,
        },
    },
    assignedTo: {
        select: {
            id: true,
            username: true,
            avatar: true,
        },
    },
    stats: {
        select: {
            totalFromShortages: true,
            totalFromWholesale: true,
        },
    },
    dxfFiles: {
        orderBy: { createdAt: 'asc' },
    },
    manufacturingFiles: {
        orderBy: { createdAt: 'asc' },
    },
    containers: {
        include: {
            container: {
                select: {
                    name: true,
                },
            },
        },
        orderBy: {
            container: {
                name: 'asc',
            },
        },
    },
    productionElements: {
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
    },
} satisfies Prisma.ProductInclude;

export type ProductWithDetails = Prisma.ProductGetPayload<{
    include: typeof productInclude;
}>;

export class ProductsRepository {
    async findProducts(query: GetProductsQuery, departmentSlugs: string[]): Promise<ProductWithDetails[]> {
        const findManyArgs: Prisma.ProductFindManyArgs = {
            where: this.buildProductsWhere(query, departmentSlugs),
            include: productInclude,
            orderBy: [{ model: 'asc' }, { id: 'asc' }],
        };

        if (query.page && query.pageSize) {
            findManyArgs.skip = (query.page - 1) * query.pageSize;
            findManyArgs.take = query.pageSize;
        }

        return prisma.product.findMany(findManyArgs) as Promise<ProductWithDetails[]>;
    }

    async countProducts(query: GetProductsQuery, departmentSlugs: string[]): Promise<number> {
        return prisma.product.count({
            where: this.buildProductsWhere(query, departmentSlugs),
        });
    }

    async getProductsSummary(query: GetProductsQuery, departmentSlugs: string[]): Promise<{
        withDxf: number;
        withAssignee: number;
        withoutPhoto: number;
    }> {
        const where = this.buildProductsWhere(query, departmentSlugs);
        const [withDxf, withAssignee, withoutPhoto] = await Promise.all([
            prisma.product.count({
                where: {
                    ...where,
                    dxfFiles: { some: {} },
                },
            }),
            prisma.product.count({
                where: {
                    ...where,
                    assignedToId: { not: null },
                },
            }),
            prisma.product.count({
                where: {
                    ...where,
                    imagePath: null,
                    thumbnailPath: null,
                },
            }),
        ]);

        return { withDxf, withAssignee, withoutPhoto };
    }

    async findAssignees() {
        return prisma.appUser.findMany({
            select: {
                id: true,
                username: true,
                avatar: true,
            },
            orderBy: { username: 'asc' },
        });
    }

    async findContainers(): Promise<ContainerWithProductCount[]> {
        return prisma.container.findMany({
            select: containerWithProductCountSelect,
            orderBy: { name: 'asc' },
        });
    }

    async findContainerById(id: number): Promise<ContainerWithProductCount | null> {
        return prisma.container.findUnique({
            where: { id },
            select: containerWithProductCountSelect,
        });
    }

    async findContainerByName(name: string): Promise<ContainerWithProductCount | null> {
        return prisma.container.findUnique({
            where: { name },
            select: containerWithProductCountSelect,
        });
    }

    async countContainersByIds(ids: number[]): Promise<number> {
        return prisma.container.count({
            where: { id: { in: ids } },
        });
    }

    async createContainer(name: string): Promise<ContainerWithProductCount> {
        return prisma.container.create({
            data: { name },
            select: containerWithProductCountSelect,
        });
    }

    async updateContainer(id: number, name: string): Promise<ContainerWithProductCount> {
        return prisma.container.update({
            where: { id },
            data: { name },
            select: containerWithProductCountSelect,
        });
    }

    async deleteContainer(id: number): Promise<void> {
        await prisma.container.delete({ where: { id } });
    }

    async findProductById(id: number): Promise<ProductWithDetails | null> {
        return prisma.product.findUnique({
            where: { id },
            include: productInclude,
        });
    }

    async findProductBySkuCode(skuCode: string): Promise<Product | null> {
        return prisma.product.findUnique({
            where: { skuCode },
        });
    }

    async findDepartmentById(id: number) {
        return prisma.department.findUnique({
            where: { id },
            select: { id: true, slug: true },
        });
    }

    async userExists(id: number): Promise<boolean> {
        const user = await prisma.appUser.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(user);
    }

    async countProductUsage(id: number): Promise<number> {
        const [orderItems, warehouseOrderItems, shortages] = await Promise.all([
            prisma.orderItem.count({ where: { productId: id } }),
            prisma.warehouseOrderItem.count({ where: { productId: id } }),
            prisma.brakiShortage.count({ where: { productId: id } }),
        ]);

        return orderItems + warehouseOrderItems + shortages;
    }

    async createProduct(data: AddProductRequest): Promise<ProductWithDetails> {
        return prisma.product.create({
            data: {
                departmentId: data.departmentId,
                skuCode: data.skuCode,
                model: data.model,
                manualDimensions: data.manualDimensions || null,
                manufacturing: data.manufacturing || null,
                heightCm: data.heightCm ?? null,
                lengthCm: data.lengthCm ?? null,
                widthCm: data.widthCm ?? null,
                warehousePosition: data.warehousePosition || null,
                moq: data.moq ?? null,
                currentStock: data.currentStock ?? null,
                minStock: data.minStock ?? null,
                maxStock: data.maxStock ?? null,
                thumbnailPath: data.thumbnailPath || null,
                imagePath: data.imagePath || null,
                weightKg: data.weightKg ?? null,
                assignedToId: data.assignedToId ?? null,
                containers: data.containers ? {
                    create: data.containers.map((container) => ({
                        quantity: container.quantity,
                        container: { connect: { id: container.containerId } },
                    })),
                } : undefined,
                productionElements: data.productionElements ? {
                    create: data.productionElements.map((element) => ({
                        name: element.name,
                        warehousePosition: element.warehousePosition || null,
                        currentStock: element.currentStock ?? null,
                        quantityPerProduct: element.quantityPerProduct,
                    })),
                } : undefined,
            },
            include: productInclude,
        });
    }

    async createProductWithFiles(input: {
        product: AddProductRequest;
        dxfFiles: ProductFileCreateData[];
        manufacturingFiles: ProductManufacturingFileCreateData[];
    }): Promise<ProductWithDetails> {
        return prisma.$transaction(async (transaction) => {
            const product = await transaction.product.create({
                data: {
                    departmentId: input.product.departmentId,
                    skuCode: input.product.skuCode,
                    model: input.product.model,
                    manualDimensions: input.product.manualDimensions || null,
                    manufacturing: input.product.manufacturing || null,
                    heightCm: input.product.heightCm ?? null,
                    lengthCm: input.product.lengthCm ?? null,
                    widthCm: input.product.widthCm ?? null,
                    warehousePosition: input.product.warehousePosition || null,
                    moq: input.product.moq ?? null,
                    currentStock: input.product.currentStock ?? null,
                    minStock: input.product.minStock ?? null,
                    maxStock: input.product.maxStock ?? null,
                    thumbnailPath: input.product.thumbnailPath || null,
                    imagePath: input.product.imagePath || null,
                    weightKg: input.product.weightKg ?? null,
                    assignedToId: input.product.assignedToId ?? null,
                    containers: input.product.containers ? {
                        create: input.product.containers.map((container) => ({
                            quantity: container.quantity,
                            container: { connect: { id: container.containerId } },
                        })),
                    } : undefined,
                    productionElements: input.product.productionElements ? {
                        create: input.product.productionElements.map((element) => ({
                            name: element.name,
                            warehousePosition: element.warehousePosition || null,
                            currentStock: element.currentStock ?? null,
                            quantityPerProduct: element.quantityPerProduct,
                        })),
                    } : undefined,
                },
            });

            if (input.dxfFiles.length) {
                await transaction.productDxfFile.createMany({
                    data: input.dxfFiles.map((file) => ({
                        productId: product.id,
                        filePath: file.filePath,
                        originalName: file.originalName,
                    })),
                });
            }

            if (input.manufacturingFiles.length) {
                await transaction.productManufacturingFile.createMany({
                    data: input.manufacturingFiles.map((file) => ({
                        productId: product.id,
                        filePath: file.filePath,
                        originalName: file.originalName,
                        mimeType: file.mimeType,
                    })),
                });
            }

            return transaction.product.findUniqueOrThrow({
                where: { id: product.id },
                include: productInclude,
            });
        });
    }

    async updateProduct(id: number, data: PatchProductRequest): Promise<ProductWithDetails> {
        const { containers, productionElements, ...productData } = data;

        return prisma.$transaction(async (transaction) => {
            if (containers !== undefined) {
                await transaction.productContainer.deleteMany({ where: { productId: id } });

                if (containers.length > 0) {
                    await transaction.productContainer.createMany({
                        data: containers.map((container) => ({
                            productId: id,
                            ...container,
                        })),
                    });
                }
            }

            if (productionElements !== undefined) {
                const retainedElementIds = productionElements
                    .map((element) => element.id)
                    .filter((elementId): elementId is number => Boolean(elementId));

                await transaction.productProductionElement.deleteMany({
                    where: {
                        productId: id,
                        id: { notIn: retainedElementIds },
                    },
                });

                for (const element of productionElements) {
                    const elementData = {
                        name: element.name,
                        warehousePosition: element.warehousePosition || null,
                        currentStock: element.currentStock ?? null,
                        quantityPerProduct: element.quantityPerProduct,
                    };

                    if (element.id) {
                        await transaction.productProductionElement.update({
                            where: { id: element.id },
                            data: elementData,
                        });
                    } else {
                        await transaction.productProductionElement.create({
                            data: { productId: id, ...elementData },
                        });
                    }
                }
            }

            return transaction.product.update({
                where: { id },
                data: productData,
                include: productInclude,
            });
        });
    }

    async setProductAssignment(id: number, assignedToId: number | null): Promise<ProductWithDetails> {
        return prisma.product.update({
            where: { id },
            data: { assignedToId },
            include: productInclude,
        });
    }

    async findOrderItemReferences(productId: number): Promise<Array<{ orderId: number; itemId: number }>> {
        const items = await prisma.orderItem.findMany({
            where: { productId },
            select: {
                orderId: true,
                id: true,
            },
        });

        return items.map((item) => ({ orderId: item.orderId, itemId: item.id }));
    }

    async findShortageReferences(productId: number): Promise<Array<{
        departmentSlug: string;
        shortageId: number;
    }>> {
        const shortages = await prisma.brakiShortage.findMany({
            where: {
                productId,
                isArchived: false,
            },
            select: {
                id: true,
                department: {
                    select: {
                        slug: true,
                    },
                },
            },
        });

        return shortages.map((shortage) => ({
            departmentSlug: shortage.department.slug,
            shortageId: shortage.id,
        }));
    }

    async setProductImage(id: number, imagePath: string): Promise<ProductWithDetails> {
        return prisma.product.update({
            where: { id },
            data: {
                imagePath,
                thumbnailPath: imagePath,
            },
            include: productInclude,
        });
    }

    async clearProductImage(id: number): Promise<ProductWithDetails> {
        return prisma.product.update({
            where: { id },
            data: {
                imagePath: null,
                thumbnailPath: null,
            },
            include: productInclude,
        });
    }

    async createDxfFile(input: {
        productId: number;
        filePath: string;
        originalName?: string | null;
    }): Promise<ProductDxfFile> {
        return prisma.productDxfFile.create({
            data: input,
        });
    }

    async findDxfFileById(id: number): Promise<ProductDxfFile | null> {
        return prisma.productDxfFile.findUnique({
            where: { id },
        });
    }

    async findDxfFiles(productId: number): Promise<ProductDxfFile[]> {
        return prisma.productDxfFile.findMany({
            where: { productId },
            orderBy: { createdAt: 'asc' },
        });
    }

    async deleteDxfFile(id: number): Promise<void> {
        await prisma.productDxfFile.delete({
            where: { id },
        });
    }

    async findProductionElementById(id: number) {
        return prisma.productProductionElement.findUnique({
            where: { id },
        });
    }

    async setProductionElementDxfFile(
        id: number,
        filePath: string,
        originalName: string | null,
    ) {
        return prisma.productProductionElement.update({
            where: { id },
            data: {
                dxfFilePath: filePath,
                dxfOriginalName: originalName,
            },
        });
    }

    async createManufacturingFile(input: {
        productId: number;
        filePath: string;
        originalName?: string | null;
        mimeType?: string | null;
    }): Promise<ProductManufacturingFile> {
        return prisma.productManufacturingFile.create({
            data: input,
        });
    }

    async clearProductionElementDxfFile(id: number) {
        return prisma.productProductionElement.update({
            where: { id },
            data: {
                dxfFilePath: null,
                dxfOriginalName: null,
            },
        });
    }

    async findManufacturingFileById(id: number): Promise<ProductManufacturingFile | null> {
        return prisma.productManufacturingFile.findUnique({
            where: { id },
        });
    }

    async findManufacturingFiles(productId: number): Promise<ProductManufacturingFile[]> {
        return prisma.productManufacturingFile.findMany({
            where: { productId },
            orderBy: { createdAt: 'asc' },
        });
    }

    async deleteManufacturingFile(id: number): Promise<void> {
        await prisma.productManufacturingFile.delete({
            where: { id },
        });
    }

    async deleteProduct(id: number): Promise<void> {
        await prisma.product.delete({
            where: { id },
        });
    }

    private buildProductsWhere(query: GetProductsQuery, departmentSlugs: string[]): Prisma.ProductWhereInput {
        return {
            AND: [
                {
                    departmentId: query.departmentId,
                    department: query.departmentSlug ? { slug: query.departmentSlug } : undefined,
                    OR: query.search
                        ? [
                            { skuCode: { contains: query.search, mode: 'insensitive' } },
                            { model: { contains: query.search, mode: 'insensitive' } },
                        ]
                        : undefined,
                },
                { department: { slug: { in: departmentSlugs } } },
            ],
        };
    }
}
