import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductsRepository } from '../repository/products.repository.js';
import { ProductFilesService } from '../services/productFiles.service.js';
import type { getProductFilesArchive, getProductionElementDxfFilename, moveProductUpload } from '../uploads/products.upload.js';
import { makeElement, makeProduct, makeUser, testDate } from './products.fixtures.js';

const repository = vi.hoisted(() => ({
    findProductById: vi.fn<ProductsRepository['findProductById']>(),
    setProductImage: vi.fn<ProductsRepository['setProductImage']>(),
    findDxfFileById: vi.fn<ProductsRepository['findDxfFileById']>(),
    deleteDxfFile: vi.fn<ProductsRepository['deleteDxfFile']>(),
    findManufacturingFileById: vi.fn<ProductsRepository['findManufacturingFileById']>(),
    deleteManufacturingFile: vi.fn<ProductsRepository['deleteManufacturingFile']>(),
    findProductionElementById: vi.fn<ProductsRepository['findProductionElementById']>(),
    setProductionElementDxfFile: vi.fn<ProductsRepository['setProductionElementDxfFile']>(),
}));
const files = vi.hoisted(() => ({
    move: vi.fn<typeof moveProductUpload>(),
    remove: vi.fn<(path: string | null) => Promise<void>>(),
    archive: vi.fn<typeof getProductFilesArchive>(),
    elementFilename: vi.fn<typeof getProductionElementDxfFilename>(),
}));

vi.mock('../repository/products.repository.js', () => ({
    ProductsRepository: class {
        findProductById = repository.findProductById;
        setProductImage = repository.setProductImage;
        findDxfFileById = repository.findDxfFileById;
        deleteDxfFile = repository.deleteDxfFile;
        findManufacturingFileById = repository.findManufacturingFileById;
        deleteManufacturingFile = repository.deleteManufacturingFile;
        findProductionElementById = repository.findProductionElementById;
        setProductionElementDxfFile = repository.setProductionElementDxfFile;
    },
}));
vi.mock('../../../config/multer.js', () => ({ deleteUploadFileByPublicPath: files.remove }));
vi.mock('../uploads/products.upload.js', () => ({
    moveProductUpload: files.move,
    getProductFilesArchive: files.archive,
    getProductionElementDxfFilename: files.elementFilename,
}));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new ProductFilesService();
const user = makeUser();
const upload = { filePath: '/uploads/staging/new.dxf', originalName: 'new.dxf' };
const photo = { filePath: '/uploads/staging/new.jpg', originalName: 'new.jpg' };

beforeEach(() => {
    vi.resetAllMocks();
    repository.findProductById.mockResolvedValue(makeProduct());
    repository.setProductImage.mockResolvedValue(makeProduct({ imagePath: '/uploads/new.jpg', thumbnailPath: '/uploads/new.jpg' }));
    repository.findProductionElementById.mockResolvedValue(makeElement());
    repository.setProductionElementDxfFile.mockResolvedValue({ ...makeElement(), dxfFilePath: '/uploads/new.dxf' });
    files.move.mockImplementation(async (file) => ({ ...file, filePath: `/uploads/${file.originalName}` }));
    files.elementFilename.mockReturnValue('SKU-1_Element.dxf');
});

describe('ProductFilesService', () => {
    it.each([
        { name: 'setProductImage', run: () => service.setProductImage(1, null, user) },
        { name: 'addDxfFile', run: () => service.addDxfFile(1, null, user) },
        { name: 'addManufacturingFile', run: () => service.addManufacturingFile(1, null, user) },
        { name: 'setProductionElementDxfFile', run: () => service.setProductionElementDxfFile(1, 10, null, user) },
    ])('$name odrzuca brak przesłanego pliku', async ({ run }) => {
        await expect(run()).rejects.toMatchObject({ statusCode: 422 });
        expect(files.move).not.toHaveBeenCalled();
        expect(files.remove).not.toHaveBeenCalled();
    });

    describe.each([
        { name: 'setProductImage', run: () => service.setProductImage(1, photo, user) },
        { name: 'deleteProductImage', run: () => service.deleteProductImage(1, user) },
        { name: 'addDxfFile', run: () => service.addDxfFile(1, upload, user) },
        { name: 'addManufacturingFile', run: () => service.addManufacturingFile(1, upload, user) },
        { name: 'setProductionElementDxfFile', run: () => service.setProductionElementDxfFile(1, 10, upload, user) },
        { name: 'deleteDxfFile', run: () => service.deleteDxfFile(1, 2, user) },
        { name: 'deleteManufacturingFile', run: () => service.deleteManufacturingFile(1, 2, user) },
        { name: 'getFilesArchive', run: () => service.getFilesArchive(1, user) },
    ])('$name — dostęp do produktu', ({ run }) => {
        it.each([null, makeProduct({ department: { ...makeProduct().department, slug: 'other' } })])(
            'odrzuca brak produktu lub dostęp do obcego działu', async (product) => {
                repository.findProductById.mockResolvedValue(product);

                await expect(run()).rejects.toMatchObject({ statusCode: product ? 403 : 404 });
                expect(files.move).not.toHaveBeenCalled();
                expect(files.remove).not.toHaveBeenCalled();
                expect(files.archive).not.toHaveBeenCalled();
                expect(repository.setProductImage).not.toHaveBeenCalled();
                expect(repository.setProductionElementDxfFile).not.toHaveBeenCalled();
                expect(repository.deleteDxfFile).not.toHaveBeenCalled();
                expect(repository.deleteManufacturingFile).not.toHaveBeenCalled();
            },
        );
    });

    describe.each([
        { name: 'deleteDxfFile', find: 'findDxfFileById', remove: 'deleteDxfFile', run: () => service.deleteDxfFile(1, 2, user) },
        { name: 'deleteManufacturingFile', find: 'findManufacturingFileById', remove: 'deleteManufacturingFile', run: () => service.deleteManufacturingFile(1, 2, user) },
    ] as const)('$name — przynależność pliku', ({ find, remove, run }) => {
        const file = { id: 2, productId: 1, filePath: '/uploads/file', originalName: null, mimeType: null, createdAt: testDate };

        it.each([null, { ...file, productId: 99 }])('odrzuca brak pliku lub plik innego produktu', async (found) => {
            repository[find].mockResolvedValue(found);

            await expect(run()).rejects.toMatchObject({ statusCode: 404 });
            expect(repository[remove]).not.toHaveBeenCalled();
            expect(files.remove).not.toHaveBeenCalled();
        });

        it('usuwa plik własnego produktu po usunięciu jego rekordu', async () => {
            repository[find].mockResolvedValue(file);

            await run();

            expect(repository[remove]).toHaveBeenCalledExactlyOnceWith(2);
            expect(files.remove).toHaveBeenCalledExactlyOnceWith(file.filePath);
            expect(repository[remove].mock.invocationCallOrder[0]).toBeLessThan(files.remove.mock.invocationCallOrder[0]!);
        });

        it('nie usuwa pliku z dysku po błędzie usuwania rekordu', async () => {
            const error = new Error('Błąd usuwania rekordu');
            repository[find].mockResolvedValue(file);
            repository[remove].mockRejectedValue(error);

            await expect(run()).rejects.toBe(error);
            expect(files.remove).not.toHaveBeenCalled();
        });
    });

    describe('setProductImage', () => {
        it('zapisuje docelową ścieżkę przesłanego zdjęcia', async () => {
            await service.setProductImage(1, photo, user);

            expect(files.move).toHaveBeenCalledExactlyOnceWith(photo, 'SKU-1', 'photos');
            expect(repository.setProductImage).toHaveBeenCalledExactlyOnceWith(1, '/uploads/new.jpg');
            expect(files.remove).toHaveBeenCalledExactlyOnceWith('/uploads/photo.jpg');
        });

        it('nie usuwa starego zdjęcia i nie zapisuje ścieżki, jeśli przeniesienie się nie powiedzie', async () => {
            const error = new Error('Błąd przenoszenia');
            files.move.mockRejectedValue(error);

            await expect(service.setProductImage(1, photo, user)).rejects.toBe(error);
            expect(files.remove).not.toHaveBeenCalled();
            expect(repository.setProductImage).not.toHaveBeenCalled();
        });
    });

    describe('setProductionElementDxfFile', () => {
        it.each([null, { ...makeElement(), productId: 99 }])('odrzuca brak elementu lub element innego produktu', async (element) => {
            repository.findProductionElementById.mockResolvedValue(element);

            await expect(service.setProductionElementDxfFile(1, 10, upload, user)).rejects.toMatchObject({ statusCode: 404 });
            expect(files.move).not.toHaveBeenCalled();
            expect(repository.setProductionElementDxfFile).not.toHaveBeenCalled();
            expect(files.remove).not.toHaveBeenCalled();
        });

        it('przenosi DXF pod nazwę elementu i po zapisie usuwa poprzedni plik', async () => {
            await expect(service.setProductionElementDxfFile(1, 10, upload, user))
                .resolves.toMatchObject({ id: 10, dxfFilePath: '/uploads/new.dxf' });

            expect(files.elementFilename).toHaveBeenCalledWith('SKU-1', 'Element 10');
            expect(files.move).toHaveBeenCalledWith(upload, 'SKU-1', 'production-elements', 'SKU-1_Element.dxf');
            expect(repository.setProductionElementDxfFile).toHaveBeenCalledExactlyOnceWith(10, '/uploads/new.dxf');
            expect(files.remove).toHaveBeenCalledExactlyOnceWith('/uploads/element-10.dxf');
        });

        it('nie zleca usunięcia poprzedniego pliku po błędzie zapisu ścieżki', async () => {
            const error = new Error('Błąd zapisu ścieżki');
            repository.setProductionElementDxfFile.mockRejectedValue(error);

            await expect(service.setProductionElementDxfFile(1, 10, upload, user)).rejects.toBe(error);
            expect(files.remove).not.toHaveBeenCalled();
        });

        // Regresja: nazwa DXF-a wynika z SKU i nazwy elementu, więc podmiana może zachować ścieżkę.
        it('nie usuwa nowego DXF-a, gdy zastąpił plik pod tą samą ścieżką', async () => {
            const element = makeElement();
            files.move.mockResolvedValue({ ...upload, filePath: element.dxfFilePath! });
            repository.setProductionElementDxfFile.mockResolvedValue(element);

            await service.setProductionElementDxfFile(1, element.id, upload, user);

            expect(repository.setProductionElementDxfFile).toHaveBeenCalledWith(element.id, element.dxfFilePath);
            expect(files.remove).not.toHaveBeenCalled();
        });
    });

    describe('getFilesArchive', () => {
        it('zwraca null, jeśli nie ma plików do pobrania', async () => {
            files.archive.mockResolvedValue([]);

            await expect(service.getFilesArchive(1, user)).resolves.toBeNull();
        });

        it('zwraca listę plików pod nazwą archiwum z bezpiecznym SKU', async () => {
            repository.findProductById.mockResolvedValue(makeProduct({ skuCode: 'SKU/1' }));
            const archived = [{ filePath: '/absolute/file.dxf', archiveName: 'file.dxf' }];
            files.archive.mockResolvedValue(archived);

            await expect(service.getFilesArchive(1, user)).resolves.toEqual({ archiveName: 'SKU_1.zip', files: archived });
        });
    });
});
