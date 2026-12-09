import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseLinkerClient } from '../../../infrastructure/integrations/baselinker/baselinker.client.js';
import type { GlsClient } from '../../../infrastructure/integrations/gls/gls.client.js';
import type { InpostClient } from '../../../infrastructure/integrations/inpost/inpost.client.js';
import type { PackageRepository } from '../repository/package.repository.js';
import { PackageService } from '../services/package.service.js';
import { toWarehousePackageResponse } from '../mappers/package.mapper.js';
import { makeContractor, makeItem, makeOrder, makePackage, makeStatus } from './package.fixtures.js';

const repository = vi.hoisted(() => ({
    findOrderById: vi.fn<PackageRepository['findOrderById']>(),
    findPackageById: vi.fn<PackageRepository['findPackageById']>(),
    findPackages: vi.fn<PackageRepository['findPackages']>(),
    findPackageByName: vi.fn<PackageRepository['findPackageByName']>(),
    findPackageStatusByCode: vi.fn<PackageRepository['findPackageStatusByCode']>(),
    findItemStatusByCode: vi.fn<PackageRepository['findItemStatusByCode']>(),
    createPackage: vi.fn<PackageRepository['createPackage']>(),
    updatePackage: vi.fn<PackageRepository['updatePackage']>(),
    deletePackage: vi.fn<PackageRepository['deletePackage']>(),
    findItemById: vi.fn<PackageRepository['findItemById']>(),
    assignItemToPackage: vi.fn<PackageRepository['assignItemToPackage']>(),
    addItemToPackage: vi.fn<PackageRepository['addItemToPackage']>(),
    removeItemFromPackage: vi.fn<PackageRepository['removeItemFromPackage']>(),
    finishPackage: vi.fn<PackageRepository['finishPackage']>(),
    findContractorById: vi.fn<PackageRepository['findContractorById']>(),
    updatePackageLabel: vi.fn<PackageRepository['updatePackageLabel']>(),
    updateProductShippingData: vi.fn<PackageRepository['updateProductShippingData']>(),
    findPrintJobStatusByCode: vi.fn<PackageRepository['findPrintJobStatusByCode']>(),
    findActiveWarehousePrintClient: vi.fn<PackageRepository['findActiveWarehousePrintClient']>(),
    createLabelPrintJob: vi.fn<PackageRepository['createLabelPrintJob']>(),
    updatePackagePrintJob: vi.fn<PackageRepository['updatePackagePrintJob']>(),
    replacePackageErrors: vi.fn<PackageRepository['replacePackageErrors']>(),
}));
const carriers = vi.hoisted(() => ({
    gls: vi.fn<GlsClient['createShipment']>(), inpost: vi.fn<InpostClient['createShipment']>(),
    product: vi.fn<BaseLinkerClient['getProductDetailsBySku']>(),
}));
// Operacje dyskowe są mockowane, również przy zapisie i sprawdzaniu etykiet.
const files = vi.hoisted(() => ({ mkdir: vi.fn(), writeFile: vi.fn(), access: vi.fn(), remove: vi.fn() }));
vi.mock('../repository/package.repository.js', () => ({
    PackageRepository: class {
        findOrderById = repository.findOrderById;
        findPackageById = repository.findPackageById;
        findPackages = repository.findPackages;
        findPackageByName = repository.findPackageByName;
        findPackageStatusByCode = repository.findPackageStatusByCode;
        findItemStatusByCode = repository.findItemStatusByCode;
        createPackage = repository.createPackage;
        updatePackage = repository.updatePackage;
        deletePackage = repository.deletePackage;
        findItemById = repository.findItemById;
        assignItemToPackage = repository.assignItemToPackage;
        addItemToPackage = repository.addItemToPackage;
        removeItemFromPackage = repository.removeItemFromPackage;
        finishPackage = repository.finishPackage;
        findContractorById = repository.findContractorById;
        updatePackageLabel = repository.updatePackageLabel;
        updateProductShippingData = repository.updateProductShippingData;
        findPrintJobStatusByCode = repository.findPrintJobStatusByCode;
        findActiveWarehousePrintClient = repository.findActiveWarehousePrintClient;
        createLabelPrintJob = repository.createLabelPrintJob;
        updatePackagePrintJob = repository.updatePackagePrintJob;
        replacePackageErrors = repository.replacePackageErrors;
    },
}));
vi.mock('../../../infrastructure/integrations/gls/gls.client.js', () => ({ GlsClient: class { createShipment = carriers.gls; } }));
vi.mock('../../../infrastructure/integrations/inpost/inpost.client.js', () => ({ InpostClient: class { createShipment = carriers.inpost; } }));
vi.mock('../../../infrastructure/integrations/baselinker/baselinker.client.js', () => ({ BaseLinkerClient: class { getProductDetailsBySku = carriers.product; } }));
vi.mock('node:fs/promises', () => ({ default: { mkdir: files.mkdir, writeFile: files.writeFile, access: files.access } }));
vi.mock('../../../config/multer.js', () => ({
    deleteUploadFileByPublicPath: files.remove, getUploadDirectory: () => '/test-uploads/labels',
    toUploadPublicPath: () => '/uploads/new-label.pdf', uploadsPublicPath: '/uploads', uploadsRootPath: '/test-uploads',
}));
vi.mock('../../../config/env.js', () => ({
    isDevelopment: false,
    env: {
        GLS_MAX_WEIGHT_KG_PL: 30.5,
        GLS_MAX_WEIGHT_KG_INTERNATIONAL: 40,
        INPOST_MAX_WEIGHT_KG_PL: 30,
        INPOST_MAX_WEIGHT_KG_INTERNATIONAL: 25,
    },
}));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new PackageService();
beforeEach(() => {
    vi.resetAllMocks();
    repository.findOrderById.mockResolvedValue(makeOrder());
    repository.findPackageById.mockResolvedValue(makePackage());
    repository.findPackages.mockResolvedValue([makePackage()]);
    repository.findPackageByName.mockResolvedValue(null);
    repository.findPackageStatusByCode.mockImplementation(async (code) => makeStatus({ id: 6, code }));
    repository.findItemStatusByCode.mockImplementation(async (code) => makeStatus({ id: 7, code }));
    repository.createPackage.mockResolvedValue(makePackage());
    repository.updatePackage.mockResolvedValue(makePackage());
    repository.findItemById.mockResolvedValue(makeItem());
    repository.addItemToPackage.mockResolvedValue(makeItem({ packageId: 10 }));
    repository.removeItemFromPackage.mockResolvedValue(makeItem());
    repository.assignItemToPackage.mockImplementation(async (_id, packageId) => makeItem({ packageId }));
    repository.finishPackage.mockResolvedValue(makePackage({ workflowStatus: makeStatus({ code: 'READY' }) }));
    repository.findContractorById.mockResolvedValue(makeContractor());
    repository.updatePackageLabel.mockResolvedValue(makePackage({ labelPath: '/uploads/new-label.pdf' }));
    repository.findPrintJobStatusByCode.mockResolvedValue(makeStatus({ id: 8 }));
    repository.findActiveWarehousePrintClient.mockResolvedValue({ id: 9 });
    repository.createLabelPrintJob.mockResolvedValue({ id: 11 });
    repository.updatePackagePrintJob.mockResolvedValue(makePackage({ printJobId: 11 }));
    carriers.gls.mockResolvedValue({ shipmentId: 'shipment', trackingNumber: 'tracking', labelBase64: 'UERG' });
    carriers.inpost.mockResolvedValue({ shipmentId: 'shipment', trackingNumber: 'tracking', labelBase64: 'UERG' });
    carriers.product.mockResolvedValue({ baselinkerProductId: 3, sku: 'SKU-3', weightKg: 2, heightCm: 10, lengthCm: 20, widthCm: 15, raw: {} });
    files.access.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('PackageService', () => {
    describe.each([
        { name: 'addPackage', run: () => service.addPackage(20, {}, undefined) },
        { name: 'patchPackage', run: () => service.patchPackage(20, 10, { weightKg: 5 }, undefined) },
        { name: 'deletePackage', run: () => service.deletePackage(20, 10, undefined) },
        { name: 'finishPackage', run: () => service.finishPackage(20, 10, {}, undefined) },
        { name: 'generatePackageLabel', run: () => service.generatePackageLabel(20, 10, {}, undefined) },
    ])('$name — typ i etap zamówienia', ({ run }) => {
        it.each([
            { order: null, code: 404 }, { order: makeOrder({ orderType: 'BULK' }), code: 409 },
            { order: makeOrder({ workflowStatus: { code: 'SHIPPED' } }), code: 409 },
        ])('blokuje niedozwoloną operację ($code)', async ({ order, code }) => {
            repository.findOrderById.mockResolvedValue(order);
            await expect(run()).rejects.toMatchObject({ statusCode: code });
            for (const write of [repository.createPackage, repository.updatePackage, repository.deletePackage, repository.finishPackage, repository.updatePackageLabel]) expect(write).not.toHaveBeenCalled();
            expect(carriers.gls).not.toHaveBeenCalled();
            expect(carriers.inpost).not.toHaveBeenCalled();
        });
    });

    it('odrzuca konflikt nazwy podczas tworzenia paczki', async () => {
        repository.createPackage.mockResolvedValue(null);
        await expect(service.addPackage(20, { name: 'P01' }, undefined)).rejects.toMatchObject({ statusCode: 409 });
    });

    it('sprawdza limit GLS przed utworzeniem paczki i akceptuje wagę równą limitowi', async () => {
        await expect(service.addPackage(20, { weightKg: 30.51 }, undefined)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.createPackage).not.toHaveBeenCalled();

        await service.addPackage(20, { weightKg: 30.5 }, undefined);
        expect(repository.createPackage).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 30.5 }));
    });

    it('przy edycji ręcznej wagi stosuje limit kuriera z istniejącej etykiety', async () => {
        repository.findContractorById.mockResolvedValue(makeContractor({ country: 'DE' }));
        repository.findPackageById.mockResolvedValue(makePackage({ labelPath: '/uploads/old.pdf', labelProvider: 'inpost' }));

        await expect(service.patchPackage(20, 10, { weightKg: 26 }, undefined)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.updatePackage).not.toHaveBeenCalled();
    });

    it('odrzuca nazwę innej paczki, ale pozwala zachować własną', async () => {
        repository.findPackageByName.mockResolvedValue({ id: 11 });
        await expect(service.patchPackage(20, 10, { name: 'P02' }, undefined)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.updatePackage).not.toHaveBeenCalled();
        repository.findPackageByName.mockResolvedValue({ id: 10 });
        await service.patchPackage(20, 10, { name: 'P01' }, undefined);
        expect(repository.updatePackage).toHaveBeenCalledOnce();
    });

    it('nie usuwa paczki zawierającej pozycje', async () => {
        await expect(service.deletePackage(20, 10, undefined)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.deletePackage).not.toHaveBeenCalled();
        expect(files.remove).not.toHaveBeenCalled();
    });

    it('nie usuwa etykiety, jeśli usunięcie rekordu paczki się nie powiedzie', async () => {
        repository.findPackageById.mockResolvedValue(makePackage({ items: [], labelPath: '/uploads/old.pdf' }));
        const error = new Error('Błąd usuwania');
        repository.deletePackage.mockRejectedValue(error);
        await expect(service.deletePackage(20, 10, undefined)).rejects.toBe(error);
        expect(files.remove).not.toHaveBeenCalled();
    });

    describe('zawartość paczki', () => {
        it('podczas zbierania dodanie pozycji ustawia status zebrany', async () => {
            await service.addItemToPackage(20, 10, { itemId: 30 }, undefined);
            expect(repository.addItemToPackage).toHaveBeenCalledWith({ itemId: 30, packageId: 10, collectedStatusId: 7 });
        });

        it('podczas produkcji braków dodanie i odpięcie zachowują status pozycji', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: { code: 'IN_PRODUCTION_SHORTAGES' } }));
            await service.addItemToPackage(20, 10, { itemId: 30 }, undefined);
            repository.findItemById.mockResolvedValue(makeItem({ packageId: 10 }));
            await service.removeItemFromPackage(20, 10, 30, undefined);
            expect(repository.assignItemToPackage).toHaveBeenNthCalledWith(1, 30, 10);
            expect(repository.assignItemToPackage).toHaveBeenNthCalledWith(2, 30, null);
            expect(repository.addItemToPackage).not.toHaveBeenCalled();
            expect(repository.removeItemFromPackage).not.toHaveBeenCalled();
        });

        it('nie pozwala zabrać pozycji z innej paczki', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ packageId: 11 }));
            await expect(service.addItemToPackage(20, 10, { itemId: 30 }, undefined)).rejects.toMatchObject({ statusCode: 409 });
            await expect(service.removeItemFromPackage(20, 10, 30, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.addItemToPackage).not.toHaveBeenCalled();
            expect(repository.removeItemFromPackage).not.toHaveBeenCalled();
        });

        it('odrzuca paczkę spoza zamówienia przed odczytem i zmianą pozycji', async () => {
            repository.findPackageById.mockResolvedValue(null);
            await expect(service.addItemToPackage(20, 99, { itemId: 30 }, undefined)).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.findPackageById).toHaveBeenCalledWith(20, 99);
            expect(repository.findItemById).not.toHaveBeenCalled();
        });

        it('odrzuca zakończenie pustej paczki', async () => {
            repository.findPackageById.mockResolvedValue(makePackage({ items: [] }));
            await expect(service.finishPackage(20, 10, {}, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.finishPackage).not.toHaveBeenCalled();
        });

        it('odrzuca zakończenie paczki z zapisaną wcześniej nadwagą', async () => {
            repository.findPackageById.mockResolvedValue(makePackage({ weightKg: 31 }));

            await expect(service.finishPackage(20, 10, {}, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.finishPackage).not.toHaveBeenCalled();
        });
    });

    describe('generatePackageLabel', () => {
        it('GLS używa sumy wag produktów, zapisuje etykietę i usuwa starą dopiero po zapisie', async () => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath: '/uploads/old.pdf' }));
            await service.generatePackageLabel(20, 10, {}, undefined);
            expect(carriers.gls).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 6, reference: 'MAG-20' }));
            expect(files.writeFile).toHaveBeenCalledWith(expect.any(String), Buffer.from('PDF'));
            expect(repository.updatePackageLabel).toHaveBeenCalledWith({ packageId: 10, labelProvider: 'gls', shipmentId: 'shipment', trackingNumber: 'tracking', labelPath: '/uploads/new-label.pdf' });
            expect(files.remove).toHaveBeenCalledExactlyOnceWith('/uploads/old.pdf');
            expect(repository.updatePackageLabel.mock.invocationCallOrder[0]).toBeLessThan(files.remove.mock.invocationCallOrder[0]!);
        });

        it('ręczna waga paczki ma pierwszeństwo przed sumą wag produktów', async () => {
            await service.generatePackageLabel(20, 10, { packageWeightKg: 12 }, undefined);
            expect(carriers.gls).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 12 }));
        });

        it.each(['carrier', 'file', 'database'] as const)('nie usuwa starej etykiety po błędzie: %s', async (stage) => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath: '/uploads/old.pdf' }));
            const error = new Error('Błąd etykiety');
            if (stage === 'carrier') carriers.gls.mockRejectedValue(error);
            if (stage === 'file') files.writeFile.mockRejectedValue(error);
            if (stage === 'database') repository.updatePackageLabel.mockRejectedValue(error);
            await expect(service.generatePackageLabel(20, 10, {}, undefined)).rejects.toBe(error);
            expect(files.remove).not.toHaveBeenCalled();
        });

        it('bez kontrahenta nie tworzy przesyłki', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ contractorId: null }));
            await expect(service.generatePackageLabel(20, 10, {}, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(carriers.gls).not.toHaveBeenCalled();
        });

        it('InPost nie pobiera danych BaseLinkera, jeśli produkt ma wymiary, a paczka ręczną wagę', async () => {
            const item = makeItem();
            repository.findPackageById.mockResolvedValue(makePackage({ items: [{ ...item, product: { ...item.product, weightKg: null } }] }));
            await service.generatePackageLabel(20, 10, { provider: 'inpost', packageWeightKg: 12 }, undefined);
            expect(carriers.product).not.toHaveBeenCalled();
            expect(carriers.inpost).toHaveBeenCalledWith(expect.objectContaining({ package: expect.objectContaining({ weightKg: 12 }) }));
        });

        it('InPost uzupełnia brakujące dane produktu tylko raz dla powtórzonego SKU produktu', async () => {
            const item = makeItem();
            const incomplete = { ...item, product: { ...item.product, heightCm: null, weightKg: null } };
            repository.findPackageById.mockResolvedValueOnce(makePackage({ items: [incomplete, { ...incomplete, id: 31 }] }));
            await service.generatePackageLabel(20, 10, { provider: 'inpost' }, undefined);
            expect(carriers.product).toHaveBeenCalledExactlyOnceWith('SKU-3');
            expect(repository.updateProductShippingData).toHaveBeenCalledExactlyOnceWith(3, { heightCm: 10, lengthCm: 20, widthCm: 15, weightKg: 2 });
            expect(carriers.inpost).toHaveBeenCalledOnce();
        });

        it('InPost odrzuca brak produktu w BaseLinkerze bez tworzenia przesyłki', async () => {
            const item = makeItem();
            repository.findPackageById.mockResolvedValue(makePackage({ items: [{ ...item, product: { ...item.product, weightKg: null } }] }));
            carriers.product.mockResolvedValue(null);
            await expect(service.generatePackageLabel(20, 10, { provider: 'inpost' }, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(carriers.inpost).not.toHaveBeenCalled();
            expect(repository.updatePackageLabel).not.toHaveBeenCalled();
        });
    });

    describe('printPackageLabel', () => {
        it.each([null, '/uploads/../outside.pdf', '/outside.pdf'])('odrzuca brakującą lub nieprawidłową ścieżkę: %s', async (labelPath) => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath }));
            await expect(service.printPackageLabel(20, 10, 9, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createLabelPrintJob).not.toHaveBeenCalled();
        });

        it('odrzuca brak pliku etykiety', async () => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath: '/uploads/label.pdf' }));
            files.access.mockRejectedValue(new Error('Brak pliku'));
            await expect(service.printPackageLabel(20, 10, 9, undefined)).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.createLabelPrintJob).not.toHaveBeenCalled();
        });

        it('nie tworzy wydruku dla nieaktywnego lub niemagazynowego klienta', async () => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath: '/uploads/label.pdf' }));
            repository.findActiveWarehousePrintClient.mockResolvedValue(null);
            await expect(service.printPackageLabel(20, 10, 9, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createLabelPrintJob).not.toHaveBeenCalled();
        });

        it('tworzy zadanie dla wskazanego klienta i przypisuje je do paczki', async () => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath: '/uploads/label.pdf' }));
            await expect(service.printPackageLabel(20, 10, 9, undefined)).resolves.toMatchObject({ printJobId: 11 });
            expect(repository.createLabelPrintJob).toHaveBeenCalledWith(expect.objectContaining({ printClientId: 9, pendingStatusId: 8 }));
            expect(repository.updatePackagePrintJob).toHaveBeenCalledWith(10, 11);
        });
    });

    describe('finishPackageWithLabelPrint', () => {
        it('odrzuca nadwagę u wybranego kuriera przed zakończeniem paczki', async () => {
            repository.findContractorById.mockResolvedValue(makeContractor({ country: 'DE' }));

            await expect(service.finishPackageWithLabelPrint(20, 10, {
                provider: 'inpost', weightKg: 26, printClientId: 9,
            }, undefined)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.finishPackage).not.toHaveBeenCalled();
            expect(carriers.inpost).not.toHaveBeenCalled();
            expect(repository.createLabelPrintJob).not.toHaveBeenCalled();
        });

        it.each([null, '/uploads/existing.pdf'])('generuje etykietę tylko przy jej braku (%s)', async (labelPath) => {
            repository.findPackageById.mockResolvedValue(makePackage({ labelPath }));
            const response = toWarehousePackageResponse(makePackage());
            vi.spyOn(service, 'finishPackage').mockResolvedValue(response);
            const generate = vi.spyOn(service, 'generatePackageLabel').mockResolvedValue(response);
            const print = vi.spyOn(service, 'printPackageLabel').mockResolvedValue({ package: response, printJobId: 11 });
            await service.finishPackageWithLabelPrint(20, 10, { printClientId: 9 }, undefined);
            expect(generate).toHaveBeenCalledTimes(labelPath ? 0 : 1);
            expect(print).toHaveBeenCalledExactlyOnceWith(20, 10, 9, undefined);
        });
    });

    describe('prepareMissingLabelsForTransport', () => {
        it('generuje etykietę tylko dla niegotowej paczki w zamówieniu mieszanym', async () => {
            const pendingPackage = makePackage();
            repository.findPackages.mockResolvedValue([
                pendingPackage,
                makePackage({ id: 11, workflowStatus: makeStatus({ code: 'READY' }) }),
            ]);
            const generate = vi.spyOn(service, 'generatePackageLabel')
                .mockResolvedValue(toWarehousePackageResponse(pendingPackage));

            await service.prepareMissingLabelsForTransport(20, [{ packageId: 10, manualWeightKg: 12 }], undefined);

            expect(generate).toHaveBeenCalledExactlyOnceWith(20, 10, expect.objectContaining({ packageWeightKg: 12 }), undefined);
        });

        it('zachowuje istniejącą etykietę bez tworzenia kolejnej przesyłki', async () => {
            repository.findPackages.mockResolvedValue([makePackage({ labelPath: '/uploads/existing.pdf' })]);
            const generate = vi.spyOn(service, 'generatePackageLabel');
            await service.prepareMissingLabelsForTransport(20, [{ packageId: 10, manualWeightKg: 12 }], undefined);
            expect(generate).not.toHaveBeenCalled();
            expect(carriers.gls).not.toHaveBeenCalled();
            expect(carriers.inpost).not.toHaveBeenCalled();
        });

        it('sprawdza wagi wszystkich paczek przed utworzeniem pierwszej etykiety', async () => {
            repository.findContractorById.mockResolvedValue(makeContractor({ country: 'DE' }));
            repository.findPackages.mockResolvedValue([
                makePackage(),
                makePackage({ id: 11, name: 'P02', labelPath: '/uploads/existing.pdf', labelProvider: 'inpost' }),
            ]);
            const generate = vi.spyOn(service, 'generatePackageLabel');

            await expect(service.prepareMissingLabelsForTransport(20, [
                { packageId: 10, manualWeightKg: 40 },
                { packageId: 11, manualWeightKg: 26, provider: 'gls' },
            ], undefined)).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining('P02') });
            expect(generate).not.toHaveBeenCalled();
        });

        it.each([{ packages: [] }, { packages: [{ packageId: 99, manualWeightKg: 12 }] }])('odrzuca niekompletny lub obcy zestaw paczek', async ({ packages }) => {
            const generate = vi.spyOn(service, 'generatePackageLabel');
            await expect(service.prepareMissingLabelsForTransport(20, packages, undefined)).rejects.toMatchObject({ statusCode: 422 });
            expect(generate).not.toHaveBeenCalled();
        });

        it('po błędzie jednej etykiety kontynuuje kolejne i zgłasza błąd zbiorczy', async () => {
            const packages = [makePackage(), makePackage({ id: 11, name: 'P02' })];
            repository.findPackages.mockResolvedValue(packages);
            const generate = vi.spyOn(service, 'generatePackageLabel')
                .mockRejectedValueOnce(new Error('Błąd przewoźnika'))
                .mockResolvedValueOnce(toWarehousePackageResponse(packages[1]!));
            await expect(service.prepareMissingLabelsForTransport(20, [
                { packageId: 10, manualWeightKg: 12 }, { packageId: 11, manualWeightKg: 15 },
            ], undefined)).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining('P01') });
            expect(repository.replacePackageErrors).toHaveBeenCalledWith(10, ['Błąd przewoźnika']);
            expect(generate).toHaveBeenCalledTimes(2);
            expect(generate).toHaveBeenLastCalledWith(20, 11, expect.objectContaining({ packageWeightKg: 15 }), undefined);
        });
    });
});
