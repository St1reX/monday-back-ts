import type { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarehouseOrdersRepository } from '../repository/warehouseOrders.repository.js';
import type { WarehouseItemsRepository } from '../repository/warehouseItems.repository.js';
import type { WarehousePalletsService } from '../../pallets/services/warehousePallets.service.js';
import type { PackageService } from '../../package/services/package.service.js';
import { WarehouseOrdersService } from '../services/warehouseOrders.service.js';
import { toWarehouseOrderResponse } from '../mappers/warehouseOrder.mapper.js';
import { makeCreateInput, makeDepartmentOrder, makeItem, makeMergeOrder, makeOrder, makeProduct, makeStatus, testDate, user } from './warehouse.fixtures.js';

const repository = vi.hoisted(() => ({
    findOrderById: vi.fn<WarehouseOrdersRepository['findOrderById']>(),
    findProductById: vi.fn<WarehouseOrdersRepository['findProductById']>(),
    findProductBySkuCode: vi.fn<WarehouseOrdersRepository['findProductBySkuCode']>(),
    findContractorById: vi.fn<WarehouseOrdersRepository['findContractorById']>(),
    orderNumberExists: vi.fn<WarehouseOrdersRepository['orderNumberExists']>(),
    findOrderStatusByCode: vi.fn<WarehouseOrdersRepository['findOrderStatusByCode']>(),
    findItemStatusByCode: vi.fn<WarehouseOrdersRepository['findItemStatusByCode']>(),
    findDepartmentOrderStatusByCode: vi.fn<WarehouseOrdersRepository['findDepartmentOrderStatusByCode']>(),
    findTerminalDepartmentOrderStatus: vi.fn<WarehouseOrdersRepository['findTerminalDepartmentOrderStatus']>(),
    findTerminalDepartmentItemStatus: vi.fn<WarehouseOrdersRepository['findTerminalDepartmentItemStatus']>(),
    findLaserStatusByCode: vi.fn<WarehouseOrdersRepository['findLaserStatusByCode']>(),
    findPalletStatusByCode: vi.fn<WarehouseOrdersRepository['findPalletStatusByCode']>(),
    findPackageStatusByCode: vi.fn<WarehouseOrdersRepository['findPackageStatusByCode']>(),
    findPrintJobStatusByCode: vi.fn<WarehouseOrdersRepository['findPrintJobStatusByCode']>(),
    createOrder: vi.fn<WarehouseOrdersRepository['createOrder']>(),
    createInternalOrder: vi.fn<WarehouseOrdersRepository['createInternalOrder']>(),
    addItem: vi.fn<WarehouseOrdersRepository['addItem']>(),
    setReadyForCollection: vi.fn<WarehouseOrdersRepository['setReadyForCollection']>(),
    startCollection: vi.fn<WarehouseOrdersRepository['startCollection']>(),
    withCollectionTransaction: vi.fn<WarehouseOrdersRepository['withCollectionTransaction']>(),
    finishCollectionSession: vi.fn<WarehouseOrdersRepository['finishCollectionSession']>(),
    completeCollectionWithoutShortages: vi.fn<WarehouseOrdersRepository['completeCollectionWithoutShortages']>(),
    distributeUncollectedItems: vi.fn<WarehouseOrdersRepository['distributeUncollectedItems']>(),
    markSmallOrderReadyForTransport: vi.fn<WarehouseOrdersRepository['markSmallOrderReadyForTransport']>(),
    prepareVirtualPackageTransport: vi.fn<WarehouseOrdersRepository['prepareVirtualPackageTransport']>(),
    shipOrder: vi.fn<WarehouseOrdersRepository['shipOrder']>(),
    deleteOrderWithDependencies: vi.fn<WarehouseOrdersRepository['deleteOrderWithDependencies']>(),
    withMergeTransaction: vi.fn<WarehouseOrdersRepository['withMergeTransaction']>(),
    findOrderForMerge: vi.fn<WarehouseOrdersRepository['findOrderForMerge']>(),
    mergeOrders: vi.fn<WarehouseOrdersRepository['mergeOrders']>(),
}));
const packing = vi.hoisted(() => ({
    warehousePackageExists: vi.fn<WarehouseItemsRepository['warehousePackageExists']>(),
    warehousePalletExists: vi.fn<WarehouseItemsRepository['warehousePalletExists']>(),
    findVirtualPalletId: vi.fn<WarehouseItemsRepository['findVirtualPalletId']>(),
    pallets: vi.fn<WarehousePalletsService['finalizePalletsTransport']>(),
    noContainers: vi.fn<WarehousePalletsService['finalizeNoPalletsTransport']>(),
    labels: vi.fn<PackageService['prepareMissingLabelsForTransport']>(),
}));
const effects = vi.hoisted(() => ({ notify: vi.fn(), warehouse: vi.fn(), departments: vi.fn(), items: vi.fn(), error: vi.fn(), pwpAdd: vi.fn(), wakePwp: vi.fn() }));
const files = vi.hoisted(() => ({ mkdir: vi.fn(), write: vi.fn(), readdir: vi.fn() }));
vi.mock('../repository/warehouseOrders.repository.js', () => ({
    WarehouseOrdersRepository: class {
        findOrderById = repository.findOrderById;
        findProductById = repository.findProductById;
        findProductBySkuCode = repository.findProductBySkuCode;
        findContractorById = repository.findContractorById;
        orderNumberExists = repository.orderNumberExists;
        findOrderStatusByCode = repository.findOrderStatusByCode;
        findItemStatusByCode = repository.findItemStatusByCode;
        findDepartmentOrderStatusByCode = repository.findDepartmentOrderStatusByCode;
        findTerminalDepartmentOrderStatus = repository.findTerminalDepartmentOrderStatus;
        findTerminalDepartmentItemStatus = repository.findTerminalDepartmentItemStatus;
        findLaserStatusByCode = repository.findLaserStatusByCode;
        findPalletStatusByCode = repository.findPalletStatusByCode;
        findPackageStatusByCode = repository.findPackageStatusByCode;
        findPrintJobStatusByCode = repository.findPrintJobStatusByCode;
        createOrder = repository.createOrder;
        createInternalOrder = repository.createInternalOrder;
        addItem = repository.addItem;
        setReadyForCollection = repository.setReadyForCollection;
        startCollection = repository.startCollection;
        withCollectionTransaction = repository.withCollectionTransaction;
        finishCollectionSession = repository.finishCollectionSession;
        completeCollectionWithoutShortages = repository.completeCollectionWithoutShortages;
        distributeUncollectedItems = repository.distributeUncollectedItems;
        markSmallOrderReadyForTransport = repository.markSmallOrderReadyForTransport;
        prepareVirtualPackageTransport = repository.prepareVirtualPackageTransport;
        shipOrder = repository.shipOrder;
        deleteOrderWithDependencies = repository.deleteOrderWithDependencies;
        withMergeTransaction = repository.withMergeTransaction;
        findOrderForMerge = repository.findOrderForMerge;
        mergeOrders = repository.mergeOrders;
    },
}));
vi.mock('../repository/warehouseItems.repository.js', () => ({ WarehouseItemsRepository: class {
    warehousePackageExists = packing.warehousePackageExists;
    warehousePalletExists = packing.warehousePalletExists;
    findVirtualPalletId = packing.findVirtualPalletId;
} }));
vi.mock('../../pallets/services/warehousePallets.service.js', () => ({ WarehousePalletsService: class {
    finalizePalletsTransport = packing.pallets;
    finalizeNoPalletsTransport = packing.noContainers;
} }));
vi.mock('../../package/services/package.service.js', () => ({ PackageService: class { prepareMissingLabelsForTransport = packing.labels; } }));
vi.mock('../../optima/pwp/pwp.service.js', () => ({ PWPService: class { PWPAdd = effects.pwpAdd; } }));
vi.mock('../../optima/pwp/worker/pwp.worker.js', () => ({ wakePwpWorker: effects.wakePwp }));
vi.mock('../../notifications/services/notifications.service.js', () => ({ NotificationsService: class { createForDepartments = effects.notify; } }));
vi.mock('../services/warehouseOrderImport.service.js', () => ({ WarehouseOrderImportService: class {
    createOrderNumber = () => Promise.resolve('GENERATED');
    createInternalOrderNumber = () => Promise.resolve('INTERNAL-GENERATED');
} }));
vi.mock('../sockets/warehouseSockets.js', () => ({ broadcastWarehouseChange: effects.warehouse, broadcastWarehouseDepartmentOrdersChange: effects.departments }));
vi.mock('../../orders/sockets/orderItemSockets.js', () => ({ broadcastOrderItemsChanged: effects.items }));
vi.mock('node:fs/promises', () => ({ default: { mkdir: files.mkdir, writeFile: files.write, readdir: files.readdir } }));
vi.mock('xlsx', () => ({ utils: { aoa_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {} }, write: () => Buffer.from('workbook') }));
vi.mock('../../../config/multer.js', () => ({ getUploadDirectory: (...segments: string[]) => segments.join('/') }));
vi.mock('../../../config/logger/appLogger.js', () => ({ appLogger: { error: effects.error } }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

// Transakcja jest przekazywana mockom; te testy nie sprawdzają działania bazy i blokad.
const transaction = {} as Prisma.TransactionClient;
const service = new WarehouseOrdersService();
const transportInput = { pallets: [{ palletId: 10, manualWeightKg: 20 }], packages: [] };
beforeEach(() => {
    vi.resetAllMocks();
    repository.findOrderById.mockResolvedValue(makeOrder());
    repository.findProductById.mockResolvedValue(makeProduct());
    repository.findProductBySkuCode.mockResolvedValue(makeProduct());
    repository.findContractorById.mockResolvedValue({ id: 1, name: 'Kontrahent' });
    repository.orderNumberExists.mockResolvedValue(false);
    repository.findOrderStatusByCode.mockImplementation(async (code) => makeStatus({ id: 6, code }));
    repository.findItemStatusByCode.mockImplementation(async (code) => makeStatus({ id: 7, code }));
    repository.findDepartmentOrderStatusByCode.mockResolvedValue(makeStatus({ id: 8 }));
    repository.findTerminalDepartmentOrderStatus.mockResolvedValue(makeStatus({ id: 8, isTerminal: true }));
    repository.findTerminalDepartmentItemStatus.mockResolvedValue(makeStatus({ id: 9, isTerminal: true }));
    repository.findLaserStatusByCode.mockResolvedValue(makeStatus({ id: 10 }));
    repository.findPalletStatusByCode.mockResolvedValue(makeStatus({ id: 11 }));
    repository.findPackageStatusByCode.mockResolvedValue(makeStatus({ id: 12 }));
    repository.findPrintJobStatusByCode.mockResolvedValue(makeStatus({ id: 13 }));
    for (const create of [repository.createOrder, repository.createInternalOrder, repository.setReadyForCollection, repository.startCollection, repository.completeCollectionWithoutShortages, repository.shipOrder]) create.mockResolvedValue(makeOrder());
    repository.distributeUncollectedItems.mockResolvedValue({ order: makeOrder(), dispatchedItems: [] });
    repository.addItem.mockResolvedValue({ order: makeOrder(), changedDepartmentOrderItems: [] });
    repository.withCollectionTransaction.mockImplementation(async <T>(_id: number, operation: (tx: Prisma.TransactionClient) => Promise<T>) => operation(transaction));
    repository.finishCollectionSession.mockResolvedValue(0);
    repository.markSmallOrderReadyForTransport.mockResolvedValue({ order: makeOrder() });
    repository.prepareVirtualPackageTransport.mockResolvedValue(makeOrder());
    repository.withMergeTransaction.mockImplementation(async <T>(_target: number, _source: number, operation: (tx: Prisma.TransactionClient) => Promise<T>) => operation(transaction));
    repository.findOrderForMerge.mockImplementation(async (id) => makeMergeOrder({ id }));
    repository.mergeOrders.mockResolvedValue(makeOrder());
    packing.warehousePackageExists.mockResolvedValue(true);
    packing.warehousePalletExists.mockResolvedValue(true);
    packing.findVirtualPalletId.mockResolvedValue(10);
    packing.pallets.mockResolvedValue(toWarehouseOrderResponse(makeOrder(), true));
    packing.noContainers.mockResolvedValue(toWarehouseOrderResponse(makeOrder(), true));
    files.readdir.mockResolvedValue([]);
});

describe('WarehouseOrdersService', () => {
    describe('createOrder', () => {
        it('zamówienie standardowe otrzymuje początkowe statusy i rozwiązuje produkty po SKU', async () => {
            await service.createOrder(makeCreateInput({ items: [{ skuCode: 'SKU-3', quantity: 10 }] }), user);
            expect(repository.findProductBySkuCode).toHaveBeenCalledWith('SKU-3');
            expect(repository.createOrder).toHaveBeenCalledWith(expect.objectContaining({ orderStatusId: 6, itemStatusId: 7, createdBy: 1, products: [makeProduct()] }));
            expect(repository.createInternalOrder).not.toHaveBeenCalled();
        });

        it('zamówienie wewnętrzne trafia bezpośrednio do produkcji', async () => {
            await service.createOrder(makeCreateInput({ orderType: 'INTERNAL', contractorId: undefined }), user);
            expect(repository.findOrderStatusByCode).toHaveBeenCalledWith('IN_PRODUCTION_SHORTAGES', undefined);
            expect(repository.findItemStatusByCode).toHaveBeenCalledWith('IN_PRODUCTION', undefined);
            expect(repository.createInternalOrder).toHaveBeenCalledWith(expect.objectContaining({ departmentOrderStatusId: 8, laserStatusId: 10 }));
            expect(repository.createOrder).not.toHaveBeenCalled();
        });

        it.each(['contractor', 'product', 'number'] as const)('odrzuca nieprawidłowe dane: %s', async (reason) => {
            if (reason === 'contractor') repository.findContractorById.mockResolvedValue(null);
            if (reason === 'product') repository.findProductById.mockResolvedValue(null);
            if (reason === 'number') repository.orderNumberExists.mockResolvedValue(true);
            await expect(service.createOrder(makeCreateInput(), user)).rejects.toMatchObject({ statusCode: reason === 'number' ? 409 : 404 });
            expect(repository.createOrder).not.toHaveBeenCalled();
        });
    });

    describe('startCollection', () => {
        beforeEach(() => repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'READY_FOR_COLLECTION' }) })));
        it.each([
            { reason: 'archiwalne', order: makeOrder({ archivedAt: testDate }), input: { createSession: true }, code: 409 },
            { reason: 'wewnętrzne', order: makeOrder({ orderType: 'INTERNAL' }), input: { createSession: true }, code: 409 },
            { reason: 'niewłaściwy etap', order: makeOrder(), input: { createSession: true }, code: 409 },
            { reason: 'inwersja bez noContainers', order: makeOrder({ workflowStatus: makeStatus({ code: 'READY_FOR_COLLECTION' }) }), input: { createSession: true, invertedPacking: true }, code: 422 },
            { reason: 'inwersja małego zamówienia', order: makeOrder({ orderType: 'SMALL', workflowStatus: makeStatus({ code: 'READY_FOR_COLLECTION' }) }), input: { createSession: true, noContainers: true, invertedPacking: true }, code: 422 },
            { reason: 'zmiana trybu po rozpoczęciu', order: makeOrder({ packingStartedAt: testDate, workflowStatus: makeStatus({ code: 'COLLECTING' }) }), input: { createSession: true, noContainers: true }, code: 409 },
        ])('odrzuca rozpoczęcie: $reason', async ({ order, input, code }) => {
            repository.findOrderById.mockResolvedValue(order);
            await expect(service.startCollection(20, input, user)).rejects.toMatchObject({ statusCode: code });
            expect(repository.startCollection).not.toHaveBeenCalled();
        });

        it('sesja wymaga zalogowania, ale praca bez sesji go nie wymaga', async () => {
            await expect(service.startCollection(20, { createSession: true }, undefined)).rejects.toMatchObject({ statusCode: 401 });
            expect(repository.startCollection).not.toHaveBeenCalled();
            await service.startCollection(20, { createSession: false }, undefined);
            expect(repository.startCollection).toHaveBeenCalledWith(expect.objectContaining({ createSession: false, userId: null }));
        });

        it('inwersja w trybie noContainers przekazuje statusy zebrania i wirtualnej palety', async () => {
            await service.startCollection(20, { createSession: true, noContainers: true, invertedPacking: true }, user);
            expect(repository.startCollection).toHaveBeenCalledWith({ orderId: 20, collectingStatusId: 6, createSession: true, userId: 1, noContainers: true, invertedPacking: true, collectedItemStatusId: 7, virtualPalletStatusId: 11 });
        });

        it.each([null, true])('tryb bez paczek tworzy P01 przy rozpoczęciu zbierania (wartość początkowa: %s)', async (noContainers) => {
            repository.findOrderById.mockResolvedValue(makeOrder({
                orderType: 'SMALL', noContainers,
                workflowStatus: makeStatus({ code: 'READY_FOR_COLLECTION' }),
            }));
            await service.startCollection(20, { createSession: true, noContainers: noContainers === null ? true : undefined }, user);
            expect(repository.startCollection).toHaveBeenCalledWith(expect.objectContaining({
                noContainers: true, virtualPalletStatusId: null, virtualPackageStatusId: 12,
            }));
        });

        it.each([false, true])('odrzuca zmianę zadeklarowanego trybu noContainers = %s', async (noContainers) => {
            repository.findOrderById.mockResolvedValue(makeOrder({
                orderType: 'SMALL', noContainers,
                workflowStatus: makeStatus({ code: 'READY_FOR_COLLECTION' }),
            }));
            await expect(service.startCollection(20, { createSession: true, noContainers: !noContainers }, user))
                .rejects.toMatchObject({ statusCode: 409 });
            expect(repository.startCollection).not.toHaveBeenCalled();
        });

        it('obsługuje konflikt etapu wykryty podczas zapisu', async () => {
            repository.startCollection.mockResolvedValue(null);
            await expect(service.startCollection(20, { createSession: true }, user)).rejects.toMatchObject({ statusCode: 409 });
        });
    });

    describe('finishCollection', () => {
        beforeEach(() => repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'COLLECTING' }) })));
        it('nie kończy sesji anonimowo bez force', async () => {
            await expect(service.finishCollection(20, { force: false }, undefined)).rejects.toMatchObject({ statusCode: 401 });
            expect(repository.withCollectionTransaction).not.toHaveBeenCalled();
        });

        it('nie rozpoczyna dystrybucji, jeśli inny użytkownik nadal zbiera', async () => {
            repository.finishCollectionSession.mockResolvedValue(1);
            await service.finishCollection(20, { force: false }, user);
            expect(repository.findOrderById).toHaveBeenCalledWith(20, transaction);
            expect(repository.distributeUncollectedItems).not.toHaveBeenCalled();
            expect(effects.departments).not.toHaveBeenCalled();
        });

        it('odrzuca brak aktywnej sesji użytkownika', async () => {
            repository.finishCollectionSession.mockResolvedValue(null);
            await expect(service.finishCollection(20, { force: false }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.distributeUncollectedItems).not.toHaveBeenCalled();
        });

        it('po ostatniej sesji grupuje tylko niezebrane pozycje według działu produktu', async () => {
            const first = makeItem();
            repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'COLLECTING' }), items: [
                first, makeItem({ id: 31 }), makeItem({ id: 32, workflowStatus: makeStatus({ code: 'COLLECTED' }) }),
            ] }));
            await service.finishCollection(20, { force: false }, user);
            expect(repository.distributeUncollectedItems).toHaveBeenCalledWith(expect.objectContaining({
                departmentOrders: [{ departmentId: 1, name: 'MAG-20-production', warehouseItemIds: [30, 31] }],
            }), transaction);
        });

        it('zapisuje jedno zlecenie PWP w transakcji dystrybucji i powiadamia działy', async () => {
            repository.distributeUncollectedItems.mockResolvedValue({
                order: makeOrder({ departmentOrders: [makeDepartmentOrder()] }),
                dispatchedItems: [{ productId: 1, quantity: 2 }, { productId: 1, quantity: 3 }],
            });
            await service.finishCollection(20, { force: false }, user, 'client-1');
            expect(effects.pwpAdd).toHaveBeenCalledExactlyOnceWith({ products: [{ productId: 1, quantity: 5 }] }, { updateLocalStock: false, transaction });
            expect(effects.wakePwp).toHaveBeenCalledExactlyOnceWith();
            expect(effects.departments).toHaveBeenCalledWith(expect.objectContaining({ warehouseOrderId: 20, departmentOrders: [{ id: 40, departmentSlug: 'production' }], sourceClientId: 'client-1' }));
            expect(effects.notify).toHaveBeenCalledWith(expect.objectContaining({ departmentIds: [1], excludeUserId: 1 }));
        });

        it('przerywa zakończenie zbierania, gdy zapis zlecenia PWP się nie powiedzie', async () => {
            repository.distributeUncollectedItems.mockResolvedValue({
                order: makeOrder({ workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }) }),
                dispatchedItems: [{ productId: 1, quantity: 91 }],
            });
            const error = new Error('Błąd zapisu PWP');
            effects.pwpAdd.mockRejectedValue(error);

            await expect(service.finishCollection(20, { force: false }, user)).rejects.toBe(error);
            expect(effects.wakePwp).not.toHaveBeenCalled();
            expect(effects.departments).not.toHaveBeenCalled();
            expect(effects.notify).not.toHaveBeenCalled();
        });

        it('bez niezebranych pozycji kończy zbieranie bez tworzenia zamówień działowych', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'COLLECTING' }), items: [makeItem({ workflowStatus: makeStatus({ code: 'COLLECTED' }) })] }));
            await service.finishCollection(20, { force: true }, undefined);
            expect(repository.completeCollectionWithoutShortages).toHaveBeenCalledWith(20, 6, transaction);
            expect(repository.distributeUncollectedItems).not.toHaveBeenCalled();
        });

        it('nie wysyła powiadomień po błędzie dystrybucji', async () => {
            const error = new Error('Błąd dystrybucji');
            repository.distributeUncollectedItems.mockRejectedValue(error);
            await expect(service.finishCollection(20, { force: false }, user)).rejects.toBe(error);
            expect(effects.departments).not.toHaveBeenCalled();
            expect(effects.notify).not.toHaveBeenCalled();
        });
    });

    describe('markReadyForTransport', () => {
        const smallOrder = makeOrder({
            orderType: 'SMALL',
            workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }),
            packages: [{ workflowStatus: { code: 'NOT_READY' } }],
        });

        beforeEach(() => repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }) })));
        it('wymaga ukończenia wszystkich zamówień działowych', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }), departmentOrders: [makeDepartmentOrder()] }));
            await expect(service.markReadyForTransport(20, transportInput, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(packing.pallets).not.toHaveBeenCalled();
        });

        it.each([false, true])('dobiera finalizację palet dla noContainers = %s', async (noContainers) => {
            repository.findOrderById.mockResolvedValue(makeOrder({ noContainers, workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }) }));
            await service.markReadyForTransport(20, transportInput, user);
            if (noContainers) expect(packing.noContainers).toHaveBeenCalledWith(20, { pallets: [{ manualWeightKg: 20 }] }, user);
            else expect(packing.pallets).toHaveBeenCalledWith(20, { pallets: transportInput.pallets }, user);
        });

        it('małe zamówienie wymaga drukarki przed generowaniem etykiet', async () => {
            repository.findOrderById.mockResolvedValue(smallOrder);
            await expect(service.markReadyForTransport(20, { pallets: [], packages: [] }, user)).rejects.toMatchObject({ statusCode: 422 });
            expect(packing.labels).not.toHaveBeenCalled();
        });

        it('przekazuje gotowe paczki do transportu bez wag i klienta druku', async () => {
            repository.findOrderById.mockResolvedValue({
                ...smallOrder,
                packages: [{ workflowStatus: { code: 'READY' } }],
            });

            await service.markReadyForTransport(20, { pallets: [], packages: [] }, user);

            expect(repository.markSmallOrderReadyForTransport).toHaveBeenCalledExactlyOnceWith({
                orderId: 20, packages: [], waitingOrderStatusId: 6, packagePreparation: undefined,
            });
            expect(repository.findPrintJobStatusByCode).not.toHaveBeenCalled();
            expect(packing.labels).not.toHaveBeenCalled();
        });

        it('przygotowuje P01 bez wagi, etykiety i klienta druku', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({
                orderType: 'SMALL', noContainers: true,
                workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }),
            }));
            await service.markReadyForTransport(20, { pallets: [], packages: [] }, user);
            expect(repository.prepareVirtualPackageTransport).toHaveBeenCalledWith(
                { orderId: 20, readyPackageStatusId: 12, waitingOrderStatusId: 6 }, transaction,
            );
            expect(packing.labels).not.toHaveBeenCalled();
        });

        it('małe zamówienie przygotowuje etykiety przed finalizacją i przekazuje wagi oraz drukarkę', async () => {
            repository.findOrderById.mockResolvedValue(smallOrder);
            const packages = [{ packageId: 10, manualWeightKg: 12 }];
            await service.markReadyForTransport(20, { pallets: [], packages, printClientId: 9 }, user);
            expect(repository.markSmallOrderReadyForTransport).toHaveBeenCalledWith({
                orderId: 20, packages, waitingOrderStatusId: 6,
                packagePreparation: { printClientId: 9, readyPackageStatusId: 12, pendingPrintStatusId: 13 },
            });
            expect(packing.labels.mock.invocationCallOrder[0]).toBeLessThan(repository.markSmallOrderReadyForTransport.mock.invocationCallOrder[0]!);
        });

        it('błąd etykiet nie pozwala sfinalizować transportu paczek', async () => {
            repository.findOrderById.mockResolvedValue(smallOrder);
            const error = new Error('Błąd etykiet');
            packing.labels.mockRejectedValue(error);
            await expect(service.markReadyForTransport(20, { pallets: [], packages: [], printClientId: 9 }, user)).rejects.toBe(error);
            expect(repository.markSmallOrderReadyForTransport).not.toHaveBeenCalled();
        });

        it.each(['missing_package_weights', 'unassigned_collected_items', 'pending_department_orders', 'incomplete_packages', 'inactive_print_client'] as const)('obsługuje konflikt finalizacji: %s', async (reason) => {
            repository.findOrderById.mockResolvedValue(smallOrder);
            repository.markSmallOrderReadyForTransport.mockResolvedValue({ reason });
            await expect(service.markReadyForTransport(20, { pallets: [], packages: [], printClientId: 9 }, user)).rejects.toMatchObject({ statusCode: reason === 'missing_package_weights' ? 422 : 409 });
        });
    });

    describe('addItem', () => {
        it('zamówienie oczekujące na transport cofa do produkcji braków', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ workflowStatus: makeStatus({ code: 'WAITING_FOR_TRANSPORT' }) }));
            await service.addItem(20, { productId: 3, quantity: 2, statusCode: 'PRODUCTION_READY', palletId: 10 }, user);
            expect(repository.addItem).toHaveBeenCalledWith(expect.objectContaining({ expectedOrderStatusId: 5, resetOrderStatusId: 6, departmentOrderIsTerminal: true, departmentItemStatusId: 9 }));
        });

        it.each(['order_status_changed', 'department_ready'] as const)('odrzuca konflikt zapisu: %s', async (result) => {
            repository.addItem.mockResolvedValue(result);
            await expect(service.addItem(20, { productId: 3, quantity: 2, statusCode: 'NOT_COLLECTED' }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(effects.items).not.toHaveBeenCalled();
        });
    });

    describe('ship', () => {
        it('wysyła zamówienie bez paczek prosto z produkcji bez przygotowania P01', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({
                orderType: 'SMALL', noContainers: true,
                workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }),
                items: [makeItem({ workflowStatus: makeStatus({ code: 'PRODUCTION_READY' }) })],
                departmentOrders: [makeDepartmentOrder({ workflowStatus: makeStatus({ isTerminal: true }) })],
            }));
            await service.ship(20, user);
            expect(repository.shipOrder).toHaveBeenCalledWith({ orderId: 20, shippedStatusId: 6 }, transaction);
            expect(repository.prepareVirtualPackageTransport).not.toHaveBeenCalled();
        });

        it.each([
            { items: [makeItem({ workflowStatus: makeStatus({ code: 'ERROR' }) })] },
            { departmentOrders: [makeDepartmentOrder()] },
        ])('blokuje przygotowanie i bezpośrednią wysyłkę niedokończonego zamówienia', async (overrides) => {
            repository.findOrderById.mockResolvedValue(makeOrder({
                orderType: 'SMALL', noContainers: true,
                workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }),
                ...overrides,
            }));
            await expect(service.markReadyForTransport(20, { pallets: [], packages: [] }, user)).rejects.toMatchObject({ statusCode: 409 });
            await expect(service.ship(20, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.prepareVirtualPackageTransport).not.toHaveBeenCalled();
            expect(repository.shipOrder).not.toHaveBeenCalled();
        });

        it('standardowe zamówienie wymaga oczekiwania na transport', async () => {
            await expect(service.ship(20, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.shipOrder).not.toHaveBeenCalled();
        });

        it('nie archiwizuje wewnętrznego zamówienia z niezakończonym działem', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ orderType: 'INTERNAL', workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }), departmentOrders: [makeDepartmentOrder()] }));
            await expect(service.ship(20, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.shipOrder).not.toHaveBeenCalled();
        });

        it('ukończone zamówienie wewnętrzne może zostać zarchiwizowane bez transportu', async () => {
            repository.findOrderById.mockResolvedValue(makeOrder({ orderType: 'INTERNAL', workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }), departmentOrders: [makeDepartmentOrder({ workflowStatus: makeStatus({ isTerminal: true }) })] }));
            await service.ship(20, user);
            expect(repository.shipOrder).toHaveBeenCalledWith({ orderId: 20, shippedStatusId: 6 });
            expect(effects.departments).toHaveBeenCalledOnce();
        });
    });

    describe('mergeOrders', () => {
        it('nie scala zamówienia z samym sobą', async () => {
            await expect(service.mergeOrders(20, { sourceOrderId: 20 }, user)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.withMergeTransaction).not.toHaveBeenCalled();
        });

        it.each([
            makeMergeOrder({ contractorId: 2 }), makeMergeOrder({ orderType: 'SMALL' }),
            makeMergeOrder({ noContainers: true }), makeMergeOrder({ archivedAt: testDate }),
            makeMergeOrder({ packingStartedAt: testDate }), makeMergeOrder({ items: [] }),
            makeMergeOrder({ items: [makeItem({ palletId: 10 })] }),
        ])('odrzuca niezgodne lub rozpoczęte zamówienia', async (source) => {
            repository.findOrderForMerge.mockImplementation(async (id) => id === 20 ? makeMergeOrder() : { ...source, id });
            await expect(service.mergeOrders(20, { sourceOrderId: 21 }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.mergeOrders).not.toHaveBeenCalled();
        });

        it('sumuje ilości wspólnych produktów, zachowując ID pierwszej pozycji', async () => {
            repository.findOrderForMerge.mockImplementation(async (id) => makeMergeOrder({ id, items: [makeItem({ id: id === 20 ? 30 : 31, quantity: id === 20 ? 10 : 2 })] }));
            await service.mergeOrders(20, { sourceOrderId: 21 }, user);
            expect(repository.mergeOrders).toHaveBeenCalledWith(20, 21, [{ id: 30, quantity: 12, sortOrder: 0 }], transaction, null);
        });

        it('odrzuca sumę przekraczającą zakres ilości w bazie', async () => {
            repository.findOrderForMerge.mockResolvedValue(makeMergeOrder({ items: [makeItem({ quantity: 2_147_483_647 })] }));
            await expect(service.mergeOrders(20, { sourceOrderId: 21 }, user)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.mergeOrders).not.toHaveBeenCalled();
        });

        it('błąd plików po scaleniu zwraca jako filesError i powiadamia oba zamówienia', async () => {
            files.write.mockRejectedValue(new Error('Błąd zapisu XLSX'));
            await expect(service.mergeOrders(20, { sourceOrderId: 21 }, user)).resolves.toMatchObject({ id: 20, filesError: expect.any(String) });
            expect(repository.mergeOrders).toHaveBeenCalledOnce();
            expect(effects.warehouse.mock.calls.map((call) => call[0].warehouseOrderId)).toEqual([20, 21]);
        });
    });

    it('nie usuwa wysłanego ani archiwalnego zamówienia', async () => {
        repository.findOrderById.mockResolvedValue(makeOrder({ archivedAt: testDate }));
        await expect(service.deleteOrder(20, user)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.deleteOrderWithDependencies).not.toHaveBeenCalled();
    });
});
