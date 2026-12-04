import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { assertDepartmentAccess, getAccessibleDepartmentSlugs } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { toProductResponse } from '../mappers/product.mapper.js';
import { ProductsRepository } from '../repository/products.repository.js';
import { broadcastProductModified } from '../sockets/productSockets.ts';
import type { AppUser } from '../../../types/appUser.types.js';
import type {
    AddProductRequest,
    AddProductFilesRequest,
    GetProductsQuery,
    PatchProductRequest,
} from '../types/requests/products.request.types.js';
import type { ProductResponse, ProductsPageResponse } from '../types/responses/products.response.types.js';

const productsRepository = new ProductsRepository();

export class ProductsService {
    /**
     * Zwraca produkty wyłącznie z działów dostępnych użytkownikowi, według filtrów zapytania.
     * Gdy podano page i pageSize, zwraca stronę z liczbą wyników i podsumowaniem; w przeciwnym razie samą listę.
     */
    async getProducts(query: GetProductsQuery, user: AppUser): Promise<ProductResponse[] | ProductsPageResponse> {
        const departmentSlugs = getAccessibleDepartmentSlugs(user);
        if (query.page && query.pageSize) {
            const [products, total, summary] = await Promise.all([
                productsRepository.findProducts(query, departmentSlugs),
                productsRepository.countProducts(query, departmentSlugs),
                productsRepository.getProductsSummary(query, departmentSlugs),
            ]);

            return {
                items: products.map(toProductResponse),
                total,
                page: query.page,
                pageSize: query.pageSize,
                summary,
            };
        }

        const products = await productsRepository.findProducts(query, departmentSlugs);

        return products.map(toProductResponse);
    }

    /** Zwraca produkt po sprawdzeniu jego istnienia i przypisania użytkownika do działu produktu. */
    async getProduct(id: number, user: AppUser): Promise<ProductResponse> {
        const product = await this.ensureProductExists(id);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.read,
        });

        return toProductResponse(product);
    }

    /**
     * Tworzy produkt z unikalnym SKU po sprawdzeniu dostępu do działu, użytkownika i jednostek pomocniczych.
     * Produkt, przypisania jednostek, elementy produkcyjne i metadane już przesłanych plików zapisuje w jednej transakcji.
     */
    async addProduct(
        input: AddProductRequest,
        user: AppUser,
        files?: AddProductFilesRequest,
    ): Promise<ProductResponse> {
        const department = await this.ensureDepartmentExists(input.departmentId);
        assertDepartmentAccess(user, {
            department: department.slug,
            level: accessLevels.write,
        });
        await this.ensureUserExists(input.assignedToId);
        await this.ensureSkuCodeIsAvailable(input.skuCode);
        await this.ensureContainersExist(input.containers);

        const imagePath = files?.imagePath || input.imagePath;
        const product = await productsRepository.createProductWithFiles({
            product: { ...input, imagePath, thumbnailPath: imagePath || input.thumbnailPath },
            dxfFiles: files?.dxfFiles || [],
            manufacturingFiles: files?.manufacturingFiles || [],
        });
        return toProductResponse(product);
    }

    /**
     * Aktualizuje produkt po sprawdzeniu dostępu do obecnego i ewentualnego nowego działu oraz poprawności powiązań.
     * Przesłane listy jednostek i elementów określają ich pełny nowy skład; po zapisie usuwa DXF-y pominiętych elementów.
     * Zmiany danych współdzielonych powiadamiają socketami powiązane zamówienia i niearchiwalne braki.
     */
    async patchProduct(
        id: number,
        input: PatchProductRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<ProductResponse> {
        const currentProduct = await this.ensureProductExists(id);
        assertDepartmentAccess(user, {
            department: currentProduct.department.slug,
            level: accessLevels.write,
        });

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji produktu.',
            );
        }

        if (input.departmentId) {
            const department = await this.ensureDepartmentExists(input.departmentId);
            assertDepartmentAccess(user, {
                department: department.slug,
                level: accessLevels.write,
            });
        }

        await this.ensureUserExists(input.assignedToId);
        await this.ensureContainersExist(input.containers);
        this.ensureProductionElementsBelongToProduct(input.productionElements, currentProduct);

        if (input.skuCode && input.skuCode !== currentProduct.skuCode) {
            await this.ensureSkuCodeIsAvailable(input.skuCode);
        }

        const product = await productsRepository.updateProduct(id, input);

        if (input.productionElements !== undefined) {
            const retainedElementIds = new Set(
                input.productionElements
                    .map((element) => element.id)
                    .filter((elementId): elementId is number => Boolean(elementId)),
            );
            await Promise.all(
                currentProduct.productionElements
                    .filter((element) => !retainedElementIds.has(element.id))
                    .map((element) => deleteUploadFileByPublicPath(element.dxfFilePath)),
            );
        }

        if (productChangesAffectLinkedViews(input, currentProduct)) {
            const [orderItems, shortages] = await Promise.all([
                productsRepository.findOrderItemReferences(product.id),
                productsRepository.findShortageReferences(product.id),
            ]);
            broadcastProductModified({
                productId: product.id,
                orderItems,
                shortages,
                actor: toSocketActor(user),
                options: { sourceClientId },
            });
        }

        return toProductResponse(product);
    }

    /**
     * Trwale usuwa produkt po sprawdzeniu dostępu do działu i braku użycia w zamówieniach lub brakach, również archiwalnych.
     * Po usunięciu rekordu usuwa zdjęcie, pliki DXF, instrukcje wytwarzania i DXF-y elementów produkcyjnych.
     */
    async deleteProduct(id: number, user: AppUser): Promise<void> {
        const product = await this.ensureProductExists(id);
        assertDepartmentAccess(user, {
            department: product.department.slug,
            level: accessLevels.manage,
        });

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
            ...product.manufacturingFiles.map((file) =>
                deleteUploadFileByPublicPath(file.filePath),
            ),
            ...product.productionElements.map((element) =>
                deleteUploadFileByPublicPath(element.dxfFilePath),
            ),
        ]);
    }

    private async ensureProductExists(id: number) {
        const product = await productsRepository.findProductById(id);
        if (product) return product;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Produkt nie istnieje.');
    }

    private async ensureSkuCodeIsAvailable(skuCode: string): Promise<void> {
        const product = await productsRepository.findProductBySkuCode(skuCode);
        if (!product) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Produkt o takim SKU już istnieje.');
    }

    private async ensureDepartmentExists(departmentId: number) {
        const department = await productsRepository.findDepartmentById(departmentId);
        if (department) return department;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Dział nie istnieje.');
    }

    private async ensureUserExists(userId?: number | null): Promise<void> {
        if (!userId) return;

        const exists = await productsRepository.userExists(userId);
        if (exists) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Użytkownik nie istnieje.');
    }

    private async ensureContainersExist(containers?: Array<{ containerId: number }>): Promise<void> {
        if (containers === undefined || containers.length === 0) return;

        const ids = containers.map((container) => container.containerId);
        const count = await productsRepository.countContainersByIds(ids);

        if (count === ids.length) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Co najmniej jedna jednostka nie istnieje.');
    }


    /** Dopuszcza nowe elementy bez ID, a istniejące ID muszą należeć do edytowanego produktu. */
    private ensureProductionElementsBelongToProduct(
        elements: Array<{ id?: number }> | undefined,
        product: { productionElements: Array<{ id: number }> },
    ): void {
        if (elements === undefined) return;

        const currentElementIds = new Set(product.productionElements.map((element) => element.id));
        const hasForeignElement = elements.some(
            (element) => element.id !== undefined && !currentElementIds.has(element.id),
        );

        if (!hasForeignElement) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Co najmniej jeden element produkcyjny nie należy do produktu.',
        );
    }
}

/** Wskazuje zmiany danych współdzielonych wymagające odświeżenia powiązanych zamówień i braków. */
function productChangesAffectLinkedViews(
    input: PatchProductRequest,
    currentProduct: { assignedToId: number | null; manualDimensions: string | null; model: string; skuCode: string },
): boolean {
    return (
        (input.assignedToId !== undefined && input.assignedToId !== currentProduct.assignedToId) ||
        (input.manualDimensions !== undefined && input.manualDimensions !== currentProduct.manualDimensions) ||
        (input.model !== undefined && input.model !== currentProduct.model) ||
        (input.skuCode !== undefined && input.skuCode !== currentProduct.skuCode) ||
        input.productionElements !== undefined
    );
}
