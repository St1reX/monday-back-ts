import type { Prisma, Product, ProductDxfFile, ProductManufacturingFile } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddProductRequest,
    GetProductsQuery,
    PatchProductRequest,
} from '../types/products.request.types.js';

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
} satisfies Prisma.ProductInclude;

export type ProductWithDetails = Prisma.ProductGetPayload<{
    include: typeof productInclude;
}>;

export class ProductsRepository {
    async findProducts(query: GetProductsQuery): Promise<ProductWithDetails[]> {
        return prisma.product.findMany({
            where: {
                departmentId: query.departmentId,
                department: query.departmentSlug ? { slug: query.departmentSlug } : undefined,
                OR: query.search
                    ? [
                        { skuCode: { contains: query.search, mode: 'insensitive' } },
                        { model: { contains: query.search, mode: 'insensitive' } },
                    ]
                    : undefined,
            },
            include: productInclude,
            orderBy: [{ model: 'asc' }, { id: 'asc' }],
        });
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

    async departmentExists(id: number): Promise<boolean> {
        const department = await prisma.department.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(department);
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
                minStock: data.minStock ?? null,
                maxStock: data.maxStock ?? null,
                thumbnailPath: data.thumbnailPath || null,
                imagePath: data.imagePath || null,
                weightKg: data.weightKg ?? null,
                assignedToId: data.assignedToId ?? null,
                isSs: data.isSs ?? false,
            },
            include: productInclude,
        });
    }

    async updateProduct(id: number, data: PatchProductRequest): Promise<ProductWithDetails> {
        return prisma.product.update({
            where: { id },
            data,
            include: productInclude,
        });
    }

    async setProductAssignment(id: number, assignedToId: number | null): Promise<ProductWithDetails> {
        return prisma.product.update({
            where: { id },
            data: { assignedToId },
            include: productInclude,
        });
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
}
