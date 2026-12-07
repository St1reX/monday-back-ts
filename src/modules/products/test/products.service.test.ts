import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductsRepository } from '../repository/products.repository.js';
import { ProductsService } from '../services/products.service.js';
import type { PatchProductRequest } from '../types/requests/products.request.types.js';
import { makeElement, makeProduct, makeUser, testDate } from './products.fixtures.js';

const repository = vi.hoisted(() => ({
    findProducts: vi.fn<ProductsRepository['findProducts']>(),
    countProducts: vi.fn<ProductsRepository['countProducts']>(),
    getProductsSummary: vi.fn<ProductsRepository['getProductsSummary']>(),
    findProductById: vi.fn<ProductsRepository['findProductById']>(),
    findDepartmentById: vi.fn<ProductsRepository['findDepartmentById']>(),
    findProductBySkuCode: vi.fn<ProductsRepository['findProductBySkuCode']>(),
    userExists: vi.fn<ProductsRepository['userExists']>(),
    countContainersByIds: vi.fn<ProductsRepository['countContainersByIds']>(),
    createProductWithFiles: vi.fn<ProductsRepository['createProductWithFiles']>(),
    updateProduct: vi.fn<ProductsRepository['updateProduct']>(),
    countProductUsage: vi.fn<ProductsRepository['countProductUsage']>(),
    deleteProduct: vi.fn<ProductsRepository['deleteProduct']>(),
    findOrderItemReferences: vi.fn<ProductsRepository['findOrderItemReferences']>(),
    findShortageReferences: vi.fn<ProductsRepository['findShortageReferences']>(),
}));
const effects = vi.hoisted(() => ({
    deleteFile: vi.fn<(path: string | null) => Promise<void>>(),
    broadcast: vi.fn(),
}));

vi.mock('../repository/products.repository.js', () => ({
    ProductsRepository: class {
        findProducts = repository.findProducts;
        countProducts = repository.countProducts;
        getProductsSummary = repository.getProductsSummary;
        findProductById = repository.findProductById;
        findDepartmentById = repository.findDepartmentById;
        findProductBySkuCode = repository.findProductBySkuCode;
        userExists = repository.userExists;
        countContainersByIds = repository.countContainersByIds;
        createProductWithFiles = repository.createProductWithFiles;
        updateProduct = repository.updateProduct;
        countProductUsage = repository.countProductUsage;
        deleteProduct = repository.deleteProduct;
        findOrderItemReferences = repository.findOrderItemReferences;
        findShortageReferences = repository.findShortageReferences;
    },
}));
vi.mock('../../../config/multer.js', () => ({ deleteUploadFileByPublicPath: effects.deleteFile }));
vi.mock('../sockets/productSockets.ts', () => ({ broadcastProductModified: effects.broadcast }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new ProductsService();
const user = makeUser();
const input = { departmentId: 1, skuCode: 'SKU-1', model: 'Model' };

beforeEach(() => {
    vi.resetAllMocks();
    repository.findProductById.mockResolvedValue(makeProduct());
    repository.findDepartmentById.mockResolvedValue({ id: 1, slug: 'production' });
    repository.findProductBySkuCode.mockResolvedValue(null);
    repository.userExists.mockResolvedValue(true);
    repository.countContainersByIds.mockImplementation(async (ids) => ids.length);
    repository.createProductWithFiles.mockResolvedValue(makeProduct());
    repository.updateProduct.mockResolvedValue(makeProduct());
    repository.countProductUsage.mockResolvedValue(0);
    repository.findOrderItemReferences.mockResolvedValue([{ orderId: 2, itemId: 3 }]);
    repository.findShortageReferences.mockResolvedValue([{ departmentSlug: 'production', shortageId: 4 }]);
});

describe('ProductsService', () => {
    describe('getProducts', () => {
        it('ogranicza wyniki, liczbę i podsumowanie do dostępnych działów', async () => {
            const query = { page: 1, pageSize: 20, search: 'Model' };
            const summary = { withDxf: 1, withAssignee: 0, withoutPhoto: 0 };
            repository.findProducts.mockResolvedValue([makeProduct()]);
            repository.countProducts.mockResolvedValue(1);
            repository.getProductsSummary.mockResolvedValue(summary);

            await expect(service.getProducts(query, user)).resolves.toMatchObject({
                items: [{ id: 1 }], total: 1, page: 1, pageSize: 20, summary,
            });
            for (const find of [repository.findProducts, repository.countProducts, repository.getProductsSummary]) {
                expect(find).toHaveBeenCalledWith(query, ['production']);
            }
        });

        it('przekazuje pusty zakres działów dla użytkownika bez przypisań', async () => {
            repository.findProducts.mockResolvedValue([]);

            await expect(service.getProducts({}, makeUser([]))).resolves.toEqual([]);
            expect(repository.findProducts).toHaveBeenCalledWith({}, []);
        });
    });

    describe('addProduct', () => {
        it('zapisuje przesłane pliki i używa zdjęcia także jako miniatury', async () => {
            const files = {
                imagePath: '/uploads/new.jpg',
                dxfFiles: [{ filePath: '/uploads/new.dxf' }],
                manufacturingFiles: [{ filePath: '/uploads/instruction.pdf' }],
            };

            await service.addProduct({ ...input, imagePath: '/old.jpg' }, user, files);

            expect(repository.createProductWithFiles).toHaveBeenCalledExactlyOnceWith({
                product: { ...input, imagePath: files.imagePath, thumbnailPath: files.imagePath },
                dxfFiles: files.dxfFiles, manufacturingFiles: files.manufacturingFiles,
            });
        });

        it.each([
            { reason: 'brak działu', code: 400, setup: () => repository.findDepartmentById.mockResolvedValue(null) },
            { reason: 'brak dostępu do działu', code: 403, setup: () => repository.findDepartmentById.mockResolvedValue({ id: 2, slug: 'other' }) },
            { reason: 'zajęte SKU', code: 409, setup: () => repository.findProductBySkuCode.mockResolvedValue(makeProduct()) },
            { reason: 'brak użytkownika', code: 400, setup: () => repository.userExists.mockResolvedValue(false) },
            { reason: 'brak jednostki', code: 400, setup: () => repository.countContainersByIds.mockResolvedValue(0) },
        ])('blokuje zapis: $reason', async ({ code, setup }) => {
            setup();

            await expect(service.addProduct({
                ...input, assignedToId: 2, containers: [{ containerId: 3, quantity: 1 }],
            }, user)).rejects.toMatchObject({ statusCode: code });
            expect(repository.createProductWithFiles).not.toHaveBeenCalled();
        });
    });

    describe('patchProduct', () => {
        it('odrzuca pustą aktualizację', async () => {
            await expect(service.patchProduct(1, {}, user)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.updateProduct).not.toHaveBeenCalled();
        });

        it('wymaga dostępu także do docelowego działu', async () => {
            repository.findDepartmentById.mockResolvedValue({ id: 2, slug: 'other' });

            await expect(service.patchProduct(1, { departmentId: 2 }, user)).rejects.toMatchObject({ statusCode: 403 });
            expect(repository.updateProduct).not.toHaveBeenCalled();
        });

        it('blokuje zmianę SKU na zajęte', async () => {
            repository.findProductBySkuCode.mockResolvedValue(makeProduct({ id: 2 }));

            await expect(service.patchProduct(1, { skuCode: 'TAKEN' }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateProduct).not.toHaveBeenCalled();
        });

        it('nie traktuje pozostawionego SKU jako konfliktu i nie powiadamia o niezmienionym modelu', async () => {
            await service.patchProduct(1, { skuCode: 'SKU-1', model: 'Model' }, user);

            expect(repository.updateProduct).toHaveBeenCalledWith(1, { skuCode: 'SKU-1', model: 'Model' });
            expect(repository.findProductBySkuCode).not.toHaveBeenCalled();
            expect(effects.broadcast).not.toHaveBeenCalled();
        });

        it('odrzuca element produkcyjny innego produktu bez zapisu i usuwania plików', async () => {
            await expect(service.patchProduct(1, {
                productionElements: [{ id: 99, name: 'Obcy', quantityPerProduct: 1 }],
            }, user)).rejects.toMatchObject({ statusCode: 400 });
            expect(repository.updateProduct).not.toHaveBeenCalled();
            expect(effects.deleteFile).not.toHaveBeenCalled();
            expect(effects.broadcast).not.toHaveBeenCalled();
        });

        it('usuwa tylko DXF-y pominiętych elementów i dopuszcza nowe elementy bez ID', async () => {
            repository.findProductById.mockResolvedValue(makeProduct({ productionElements: [makeElement(10), makeElement(11)] }));
            const productionElements = [
                { id: 10, name: 'Zachowany', quantityPerProduct: 1 },
                { name: 'Nowy', quantityPerProduct: 2 },
            ];

            await service.patchProduct(1, { productionElements }, user);

            expect(repository.updateProduct).toHaveBeenCalledWith(1, { productionElements });
            expect(effects.deleteFile).toHaveBeenCalledExactlyOnceWith('/uploads/element-11.dxf');
        });

        it('pusta lista usuwa wszystkie elementy, a brak listy pozostawia ich pliki', async () => {
            await service.patchProduct(1, { warehousePosition: 'A1' }, user);
            expect(effects.deleteFile).not.toHaveBeenCalled();
            expect(effects.broadcast).not.toHaveBeenCalled();

            await service.patchProduct(1, { productionElements: [] }, user);
            expect(effects.deleteFile).toHaveBeenCalledExactlyOnceWith('/uploads/element-10.dxf');
        });

        it.each<PatchProductRequest>([
            { assignedToId: 2 }, { manualDimensions: '10x20' }, { model: 'Nowy' },
            { skuCode: 'NEW-SKU' }, { productionElements: [] },
        ])('powiadamia powiązane widoki po zmianie %j', async (patch) => {
            await service.patchProduct(1, patch, user, 'client-1');

            expect(effects.broadcast).toHaveBeenCalledExactlyOnceWith({
                productId: 1,
                orderItems: [{ orderId: 2, itemId: 3 }],
                shortages: [{ departmentSlug: 'production', shortageId: 4 }],
                actor: { id: 1, username: 'jan' }, options: { sourceClientId: 'client-1' },
            });
        });

        it('nie usuwa plików i nie powiadamia widoków po błędzie zapisu', async () => {
            const error = new Error('Błąd zapisu');
            repository.updateProduct.mockRejectedValue(error);

            await expect(service.patchProduct(1, { productionElements: [] }, user)).rejects.toBe(error);
            expect(effects.deleteFile).not.toHaveBeenCalled();
            expect(effects.broadcast).not.toHaveBeenCalled();
        });
    });

    describe('deleteProduct', () => {
        it('blokuje usunięcie produktu używanego w zamówieniach lub brakach', async () => {
            repository.countProductUsage.mockResolvedValue(1);

            await expect(service.deleteProduct(1, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.deleteProduct).not.toHaveBeenCalled();
            expect(effects.deleteFile).not.toHaveBeenCalled();
        });

        it('po usunięciu produktu zleca usunięcie zdjęcia i wszystkich rodzajów plików', async () => {
            repository.findProductById.mockResolvedValue(makeProduct({
                dxfFiles: [{ id: 2, productId: 1, filePath: '/a.dxf', originalName: null, createdAt: testDate }],
                manufacturingFiles: [{ id: 3, productId: 1, filePath: '/b.pdf', originalName: null, mimeType: null, createdAt: testDate }],
            }));

            await service.deleteProduct(1, user);

            expect(repository.deleteProduct).toHaveBeenCalledExactlyOnceWith(1);
            expect(effects.deleteFile.mock.calls.flat()).toEqual(expect.arrayContaining([
                '/uploads/photo.jpg', '/a.dxf', '/b.pdf', '/uploads/element-10.dxf',
            ]));
            expect(effects.deleteFile).toHaveBeenCalledTimes(4);
        });

        it('nie usuwa plików po błędzie usuwania rekordu', async () => {
            const error = new Error('Błąd usuwania');
            repository.deleteProduct.mockRejectedValue(error);

            await expect(service.deleteProduct(1, user)).rejects.toBe(error);
            expect(effects.deleteFile).not.toHaveBeenCalled();
        });
    });

    describe.each([
        { name: 'getProduct', run: () => service.getProduct(1, user) },
        { name: 'patchProduct', run: () => service.patchProduct(1, { model: 'Nowy' }, user) },
        { name: 'deleteProduct', run: () => service.deleteProduct(1, user) },
    ])('$name — dostęp do produktu', ({ run }) => {
        it.each([null, makeProduct({ department: { ...makeProduct().department, slug: 'other' } })])(
            'odrzuca brak produktu lub dostęp do obcego działu', async (product) => {
                repository.findProductById.mockResolvedValue(product);

                await expect(run()).rejects.toMatchObject({ statusCode: product ? 403 : 404 });
                expect(repository.updateProduct).not.toHaveBeenCalled();
                expect(repository.deleteProduct).not.toHaveBeenCalled();
                expect(effects.deleteFile).not.toHaveBeenCalled();
                expect(effects.broadcast).not.toHaveBeenCalled();
            },
        );
    });
});
