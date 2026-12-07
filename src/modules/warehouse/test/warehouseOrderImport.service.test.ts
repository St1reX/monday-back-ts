import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WarehouseOrdersRepository } from '../repository/warehouseOrders.repository.js';
import { WarehouseOrderImportService } from '../services/warehouseOrderImport.service.js';
import { makeImportInput, makeOrder, makeProduct, testDate } from './warehouse.fixtures.js';

const repository = vi.hoisted(() => ({
    findContractorById: vi.fn<WarehouseOrdersRepository['findContractorById']>(),
    findProductsBySkuCodes: vi.fn<WarehouseOrdersRepository['findProductsBySkuCodes']>(),
    findActiveDepartments: vi.fn<WarehouseOrdersRepository['findActiveDepartments']>(),
    countOrdersByContractor: vi.fn<WarehouseOrdersRepository['countOrdersByContractor']>(),
    countInternalOrders: vi.fn<WarehouseOrdersRepository['countInternalOrders']>(),
    orderNumberExists: vi.fn<WarehouseOrdersRepository['orderNumberExists']>(),
    createImportedOrder: vi.fn<WarehouseOrdersRepository['createImportedOrder']>(),
    deleteOrderWithDependencies: vi.fn<WarehouseOrdersRepository['deleteOrderWithDependencies']>(),
}));
const files = vi.hoisted(() => ({ read: vi.fn(), mkdir: vi.fn(), rename: vi.fn() }));
// Testujemy interpretację wierszy przez serwis; odczyt binarnego XLSX jest zależnością.
const spreadsheet = vi.hoisted(() => ({ read: vi.fn(), rows: vi.fn<() => unknown[][]>() }));
vi.mock('../repository/warehouseOrders.repository.js', () => ({
    WarehouseOrdersRepository: class {
        findContractorById = repository.findContractorById;
        findProductsBySkuCodes = repository.findProductsBySkuCodes;
        findActiveDepartments = repository.findActiveDepartments;
        countOrdersByContractor = repository.countOrdersByContractor;
        countInternalOrders = repository.countInternalOrders;
        orderNumberExists = repository.orderNumberExists;
        createImportedOrder = repository.createImportedOrder;
        deleteOrderWithDependencies = repository.deleteOrderWithDependencies;
    },
}));
vi.mock('node:fs/promises', () => ({ default: { readFile: files.read, mkdir: files.mkdir, rename: files.rename } }));
vi.mock('xlsx', () => ({ read: spreadsheet.read, utils: { sheet_to_json: spreadsheet.rows } }));
vi.mock('../../../config/multer.js', () => ({ getUploadDirectory: () => '/test-uploads/documents' }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new WarehouseOrderImportService(new WarehouseOrdersRepository());
const createInput = () => ({ request: makeImportInput(), filePath: '/staging/order.xlsx', createdBy: 1, orderStatusId: 5, itemStatusId: 6 });
beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    spreadsheet.read.mockReturnValue({ SheetNames: ['Pozycje'], Sheets: { Pozycje: {} } });
    spreadsheet.rows.mockReturnValue([['SKU', 'Ilość', 'Dział', 'Model'], ['SKU-3', 10, '', '']]);
    repository.findContractorById.mockResolvedValue({ id: 1, name: 'Firma Test' });
    repository.findProductsBySkuCodes.mockResolvedValue([makeProduct()]);
    repository.findActiveDepartments.mockResolvedValue([{ id: 1, slug: 'production', name: 'Produkcja', shortcut: 'PRO' }]);
    repository.countOrdersByContractor.mockResolvedValue(0);
    repository.countInternalOrders.mockResolvedValue(0);
    repository.orderNumberExists.mockResolvedValue(false);
    repository.createImportedOrder.mockResolvedValue(makeOrder());
});
afterEach(() => vi.useRealTimers());

describe('WarehouseOrderImportService', () => {
    describe('validate', () => {
        it('normalizuje SKU, sumuje powtórzenia i pomija puste wiersze bez zapisu', async () => {
            spreadsheet.rows.mockReturnValue([['SKU', 'Ilość'], [' sku-3 ', 2], ['', ''], ['SKU-3', '3']]);
            repository.findProductsBySkuCodes.mockResolvedValue([{ ...makeProduct(), skuCode: 'sku-3' }]);
            await expect(service.validate(makeImportInput(), '/file.xlsx')).resolves.toMatchObject({ valid: true, itemsCount: 1, resolvedItemsCount: 1, issues: [] });
            expect(repository.findProductsBySkuCodes).toHaveBeenCalledWith(['SKU-3']);
            expect(repository.createImportedOrder).not.toHaveBeenCalled();
        });

        it.each(['production', 'Produkcja', ' pro '])('rozpoznaje dział nowego produktu po aliasie %s', async (department) => {
            spreadsheet.rows.mockReturnValue([['SKU', 'Ilość', 'Dział', 'Model'], ['NEW', 2, department, 'Nowy model']]);
            repository.findProductsBySkuCodes.mockResolvedValue([]);
            await expect(service.validate(makeImportInput(), '/file.xlsx')).resolves.toMatchObject({ valid: true, newProducts: [{ skuCode: 'NEW', model: 'Nowy model', department: department.trim() }] });
        });

        it.each([
            { row: ['', 2], field: 'sku' }, { row: ['SKU-3', -1], field: 'quantity' },
            { row: ['SKU-3', '1,5'], field: 'quantity' }, { row: ['NEW', 2, '', 'Model'], field: 'department' },
            { row: ['NEW', 2, 'Obcy dział', 'Model'], field: 'department' }, { row: ['NEW', 2, 'PRO', ''], field: 'model' },
        ])('zwraca błąd pola $field z numerem wiersza', async ({ row, field }) => {
            spreadsheet.rows.mockReturnValue([['Nagłówek'], row]);
            await expect(service.validate(makeImportInput(), '/file.xlsx')).resolves.toMatchObject({ valid: false, issues: expect.arrayContaining([expect.objectContaining({ row: 2, field })]) });
        });

        it('pusty plik nie jest poprawnym importem', async () => {
            spreadsheet.rows.mockReturnValue([['Nagłówek']]);
            await expect(service.validate(makeImportInput(), '/file.xlsx')).resolves.toMatchObject({ valid: false, issues: [expect.objectContaining({ field: 'file' })] });
        });

        it('odrzuca plik bez wybranego arkusza', async () => {
            spreadsheet.read.mockReturnValue({ SheetNames: [], Sheets: {} });
            await expect(service.validate(makeImportInput(), '/file.xlsx')).rejects.toMatchObject({ statusCode: 422 });
        });

        it('odrzuca błąd odczytu pliku jako błąd walidacji', async () => {
            files.read.mockRejectedValue(new Error('Brak pliku'));
            await expect(service.validate(makeImportInput(), '/file.xlsx')).rejects.toMatchObject({ statusCode: 422 });
        });
    });

    describe('create', () => {
        it('przekazuje sumę ilości istniejącego produktu oraz definicję nowego', async () => {
            spreadsheet.rows.mockReturnValue([
                ['SKU', 'Ilość', 'Dział', 'Model'], ['SKU-3', 2], ['sku-3', 3], ['NEW', 4, 'PRO', 'Nowy model'],
            ]);
            await service.create(createInput());
            expect(repository.createImportedOrder).toHaveBeenCalledWith(expect.objectContaining({ items: [
                { skuCode: 'SKU-3', quantity: 5, sortOrder: 0, productId: 3, productDefinition: null },
                { skuCode: 'NEW', quantity: 4, sortOrder: 1, productId: null, productDefinition: { departmentId: 1, model: 'Nowy model' } },
            ] }));
            expect(files.rename).toHaveBeenCalledOnce();
        });

        it('ponownie waliduje plik i nie tworzy zamówienia z błędnymi danymi', async () => {
            spreadsheet.rows.mockReturnValue([['SKU', 'Ilość'], ['SKU-3', -1]]);
            await expect(service.create(createInput())).rejects.toMatchObject({ statusCode: 422, details: { valid: false } });
            expect(repository.createImportedOrder).not.toHaveBeenCalled();
        });

        it('odrzuca zajęty numer przed zapisem', async () => {
            repository.orderNumberExists.mockResolvedValue(true);
            await expect(service.create(createInput())).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createImportedOrder).not.toHaveBeenCalled();
        });

        it('usuwa utworzone zamówienie z zależnościami, jeśli przeniesienie dokumentu zawiedzie', async () => {
            const error = new Error('Błąd przenoszenia');
            files.rename.mockRejectedValue(error);
            await expect(service.create(createInput())).rejects.toBe(error);
            expect(repository.deleteOrderWithDependencies).toHaveBeenCalledExactlyOnceWith(20);
        });

        it('nie usuwa żadnego zamówienia, jeśli jego utworzenie się nie powiodło', async () => {
            const error = new Error('Błąd zapisu');
            repository.createImportedOrder.mockRejectedValue(error);
            await expect(service.create(createInput())).rejects.toBe(error);
            expect(repository.deleteOrderWithDependencies).not.toHaveBeenCalled();
        });

        it('wewnętrzny import wymaga statusów działu i lasera', async () => {
            const input = createInput();
            input.request = makeImportInput({ orderType: 'INTERNAL', contractorId: undefined });
            await expect(service.create(input)).rejects.toMatchObject({ statusCode: 500 });
            expect(repository.createImportedOrder).not.toHaveBeenCalled();
        });
    });

    it('numer kontrahenta używa daty UTC i kolejnego licznika', async () => {
        repository.countOrdersByContractor.mockResolvedValue(9);
        await expect(service.createOrderNumber(1, ' Firma Test ')).resolves.toBe('FIRMA-TEST-20260101-010');
    });

    it('numer wewnętrzny używa osobnego licznika', async () => {
        repository.countInternalOrders.mockResolvedValue(2);
        await expect(service.createInternalOrderNumber()).resolves.toBe('INTERNAL-20260101-003');
    });
});
