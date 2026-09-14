import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toProductResponse } from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import { broadcastOrderItemUpdated } from '../../orders/sockets/orderItemSockets.js';
import { broadcastShortageUpdated } from '../../shortages/sockets/shortageSockets.js';
import type { AppUser } from '../../../types/appUser.types.js';
import type {
    AddProductRequest,
    AddProductFilesRequest,
    GetProductsQuery,
    PatchProductRequest,
} from '../types/products.request.types.js';
import type { ProductResponse, ProductsPageResponse } from '../types/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ProductsService {
    async getProducts(query: GetProductsQuery): Promise<ProductResponse[] | ProductsPageResponse> {
        if (query.page && query.pageSize) {
            const [products, total, summary] = await Promise.all([
                productsRepository.findProducts(query),
                productsRepository.countProducts(query),
                productsRepository.getProductsSummary(query),
            ]);

            return {
                items: products.map(toProductResponse),
                total,
                page: query.page,
                pageSize: query.pageSize,
                summary,
            };
        }

        const products = await productsRepository.findProducts(query);

        return products.map(toProductResponse);
    }

    async getProduct(id: number): Promise<ProductResponse> {
        const product = await this.ensureProductExists(id);

        return toProductResponse(product);
    }

    async addProduct(input: AddProductRequest, files?: AddProductFilesRequest): Promise<ProductResponse> {
        await this.ensureDepartmentExists(input.departmentId);
        await this.ensureUserExists(input.assignedToId);
        await this.ensureSkuCodeIsAvailable(input.skuCode);

        const imagePath = files?.imagePath || input.imagePath;
        const product = await productsRepository.createProductWithFiles({
            product: {
                ...input,
                imagePath,
                thumbnailPath: imagePath || input.thumbnailPath,
            },
            dxfFiles: files?.dxfFiles || [],
            manufacturingFiles: files?.manufacturingFiles || [],
        });

        return toProductResponse(product);
    }

    async patchProduct(
        id: number,
        input: PatchProductRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ProductResponse> {
        const currentProduct = await this.ensureProductExists(id);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji produktu.',
            );
        }

        if (input.departmentId) {
            await this.ensureDepartmentExists(input.departmentId);
        }

        await this.ensureUserExists(input.assignedToId);

        if (input.skuCode && input.skuCode !== currentProduct.skuCode) {
            await this.ensureSkuCodeIsAvailable(input.skuCode);
        }

        const product = await productsRepository.updateProduct(id, input);

        if (input.manualDimensions !== undefined) {
            const orderItems = await productsRepository.findOrderItemReferences(product.id);
            orderItems.forEach(({ orderId, itemId }) => {
                broadcastOrderItemUpdated(orderId, itemId, user.id, { sourceClientId });
            });
            const shortages = await productsRepository.findShortageReferences(product.id);
            shortages.forEach(({ departmentSlug, shortageId }) => {
                broadcastShortageUpdated(departmentSlug, shortageId, user.id, { sourceClientId });
            });
        }

        return toProductResponse(product);
    }

    async deleteProduct(id: number): Promise<void> {
        const product = await this.ensureProductExists(id);

        const usageCount = await productsRepository.countProductUsage(id);
        if (usageCount > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Produktu nie można usunąć, bo jest już użyty w zamówieniach albo brakach.',
            );
        }

        await productsRepository.deleteProduct(id);
        await Promise.all([
            deleteUploadFileByPublicPath(product.imagePath),
            ...product.dxfFiles.map((file) => deleteUploadFileByPublicPath(file.filePath)),
            ...product.manufacturingFiles.map((file) => deleteUploadFileByPublicPath(file.filePath)),
        ]);
    }

    private async ensureProductExists(id: number) {
        const product = await productsRepository.findProductById(id);
        if (product) return product;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Produkt nie istnieje.',
        );
    }

    private async ensureSkuCodeIsAvailable(skuCode: string): Promise<void> {
        const product = await productsRepository.findProductBySkuCode(skuCode);
        if (!product) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Produkt o takim SKU już istnieje.',
        );
    }

    private async ensureDepartmentExists(departmentId: number): Promise<void> {
        const exists = await productsRepository.departmentExists(departmentId);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Dział nie istnieje.',
        );
    }

    private async ensureUserExists(userId?: number | null): Promise<void> {
        if (!userId) return;

        const exists = await productsRepository.userExists(userId);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Użytkownik nie istnieje.',
        );
    }
}
