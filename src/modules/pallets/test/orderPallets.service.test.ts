import type { Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTriggersRepository } from '../../drivers/repository/driverTriggers.repository.js';
import type { DriverAutomationService } from '../../drivers/services/driverAutomation.service.js';
import type { PalletsRepository } from '../repository/pallets.repository.js';
import { OrderPalletsService } from '../services/orderPallets.service.js';
import { makeOrder, makeOrderItem, makePallet, makeStatus, makeWarehouseItem, testDate, user } from './pallets.fixtures.js';

const repository = vi.hoisted(() => ({
    findOrderContext: vi.fn<PalletsRepository['findOrderContext']>(),
    findPalletForOrder: vi.fn<PalletsRepository['findPalletForOrder']>(),
    findPalletById: vi.fn<PalletsRepository['findPalletById']>(),
    findDepartmentUsers: vi.fn<PalletsRepository['findDepartmentUsers']>(),
    findStatusByCode: vi.fn<PalletsRepository['findStatusByCode']>(),
    createOrderPallet: vi.fn<PalletsRepository['createOrderPallet']>(),
    updatePallet: vi.fn<PalletsRepository['updatePallet']>(),
    deletePallet: vi.fn<PalletsRepository['deletePallet']>(),
    findOrderItemsByIds: vi.fn<PalletsRepository['findOrderItemsByIds']>(),
    setOrderPalletItems: vi.fn<PalletsRepository['setOrderPalletItems']>(),
    assignOrderItemToPallet: vi.fn<PalletsRepository['assignOrderItemToPallet']>(),
    isPalletAssignedToOrder: vi.fn<PalletsRepository['isPalletAssignedToOrder']>(),
    findImportablePalletForOrder: vi.fn<PalletsRepository['findImportablePalletForOrder']>(),
    assignPalletToOrder: vi.fn<PalletsRepository['assignPalletToOrder']>(),
}));
const effects = vi.hoisted(() => ({
    transaction: vi.fn<DriverTriggersRepository['withDepartmentTransaction']>(),
    transports: vi.fn<DriverAutomationService['createTransports']>(),
    created: vi.fn(), updated: vi.fn(), deleted: vi.fn(), ready: vi.fn(), contents: vi.fn(), warehouse: vi.fn(), driver: vi.fn(),
}));
vi.mock('../repository/pallets.repository.js', () => ({
    PalletsRepository: class {
        findOrderContext = repository.findOrderContext;
        findPalletForOrder = repository.findPalletForOrder;
        findPalletById = repository.findPalletById;
        findDepartmentUsers = repository.findDepartmentUsers;
        findStatusByCode = repository.findStatusByCode;
        createOrderPallet = repository.createOrderPallet;
        updatePallet = repository.updatePallet;
        deletePallet = repository.deletePallet;
        findOrderItemsByIds = repository.findOrderItemsByIds;
        setOrderPalletItems = repository.setOrderPalletItems;
        assignOrderItemToPallet = repository.assignOrderItemToPallet;
        isPalletAssignedToOrder = repository.isPalletAssignedToOrder;
        findImportablePalletForOrder = repository.findImportablePalletForOrder;
        assignPalletToOrder = repository.assignPalletToOrder;
    },
}));
vi.mock('../../drivers/repository/driverTriggers.repository.js', () => ({ DriverTriggersRepository: class { withDepartmentTransaction = effects.transaction; } }));
vi.mock('../../drivers/services/driverAutomation.service.js', () => ({ DriverAutomationService: class { createTransports = effects.transports; } }));
vi.mock('../../drivers/sockets/driversSockets.js', () => ({ broadcastDriverTransportChange: effects.driver }));
vi.mock('../sockets/orderPalletSockets.js', () => ({
    broadcastOrderPalletCreated: effects.created, broadcastOrderPalletUpdated: effects.updated,
    broadcastOrderPalletDeleted: effects.deleted, broadcastOrderPalletReady: effects.ready,
    broadcastOrderPalletContentsUpdated: effects.contents, broadcastOrderPalletWarehouseChange: effects.warehouse,
}));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new OrderPalletsService();
// Testujemy sterowanie transakcją przez serwis; ten obiekt nie wykonuje zapytań.
const transaction = {} as Prisma.TransactionClient;

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findOrderContext.mockResolvedValue(makeOrder());
    repository.findPalletForOrder.mockResolvedValue(makePallet({ items: [makeOrderItem()] }));
    repository.findPalletById.mockResolvedValue(makePallet({ items: [makeOrderItem()] }));
    repository.findDepartmentUsers.mockResolvedValue([{ id: 1, username: 'jan' }]);
    repository.findStatusByCode.mockResolvedValue(makeStatus({ id: 6, code: 'waiting_for_driver_pickup' }));
    repository.createOrderPallet.mockResolvedValue(makePallet());
    repository.updatePallet.mockResolvedValue(makePallet());
    repository.findOrderItemsByIds.mockResolvedValue([makeOrderItem()]);
    repository.isPalletAssignedToOrder.mockResolvedValue(false);
    repository.findImportablePalletForOrder.mockResolvedValue(makePallet());
    effects.transaction.mockImplementation(async <T>(_id: number, operation: (tx: Prisma.TransactionClient) => Promise<T>) => operation(transaction));
    effects.transports.mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe('OrderPalletsService', () => {
    describe.each([
        { name: 'addPallet', run: () => service.addPallet(1, { type: 'EuPaleta', ownerUserId: 1 }, user) },
        { name: 'patchPallet', run: () => service.patchPallet(1, 10, { weight: 30 }, user) },
        { name: 'markPalletReady', run: () => service.markPalletReady(1, 10, user) },
        { name: 'setPalletItems', run: () => service.setPalletItems(1, 10, { itemIds: [2] }, user) },
        { name: 'assignItemPallet', run: () => service.assignItemPallet(1, 2, { palletId: 10 }, user) },
        { name: 'importPallet', run: () => service.importPallet(1, { palletId: 10 }, user) },
        { name: 'deletePallet', run: () => service.deletePallet(1, 10, user) },
    ])('$name — etap i dostęp', ({ run }) => {
        it.each([
            { order: null, code: 404 }, { order: makeOrder({ isArchived: true }), code: 409 },
            { order: makeOrder({ workflowStatus: { code: 'SENT_TO_WAREHOUSE' } }), code: 409 },
            { order: makeOrder({ department: { slug: 'other', shortcut: null } }), code: 403 },
            { order: makeOrder({ sourceWarehouseOrder: { orderType: 'SMALL', workflowStatus: { code: 'COLLECTING' } } }), code: 409 },
            { order: makeOrder({ sourceWarehouseOrder: { orderType: 'BULK', workflowStatus: { code: 'SHIPPED' } } }), code: 409 },
        ])('blokuje niedozwoloną operację ($code)', async ({ order, code }) => {
            repository.findOrderContext.mockResolvedValue(order);
            await expect(run()).rejects.toMatchObject({ statusCode: code });
            for (const write of [repository.createOrderPallet, repository.updatePallet, repository.deletePallet, repository.setOrderPalletItems, repository.assignOrderItemToPallet, repository.assignPalletToOrder]) {
                expect(write).not.toHaveBeenCalled();
            }
        });
    });

    it('odrzuca właściciela bez przypisania do działu', async () => {
        await expect(service.addPallet(1, { type: 'EuPaleta', ownerUserId: 99 }, user)).rejects.toMatchObject({ statusCode: 422 });
        expect(repository.createOrderPallet).not.toHaveBeenCalled();
    });

    describe.each([
        { name: 'patchPallet', run: () => service.patchPallet(1, 10, { weight: 30 }, user) },
        { name: 'markPalletReady', run: () => service.markPalletReady(1, 10, user) },
        { name: 'deletePallet', run: () => service.deletePallet(1, 10, user) },
    ])('$name — własność i blokada', ({ run }) => {
        it.each([
            { pallet: null, code: 404 },
            { pallet: makePallet({ ownerDepartmentId: 2 }), code: 403 },
            { pallet: makePallet({ workflowStatus: makeStatus({ code: 'waiting_for_driver_pickup' }) }), code: 409 },
        ])('odrzuca niedostępną paletę ($code)', async ({ pallet, code }) => {
            repository.findPalletForOrder.mockResolvedValue(pallet);
            await expect(run()).rejects.toMatchObject({ statusCode: code });
            expect(repository.updatePallet).not.toHaveBeenCalled();
            expect(repository.deletePallet).not.toHaveBeenCalled();
        });
    });

    describe('markPalletReady', () => {
        it.each([
            { pallet: makePallet(), hasItems: false, notReadyItems: 0 },
            { pallet: makePallet({ items: [makeOrderItem({ workflowStatus: null })] }), hasItems: true, notReadyItems: 1 },
            { pallet: makePallet({ warehouseItems: [makeWarehouseItem({ workflowStatus: makeStatus() })] }), hasItems: true, notReadyItems: 1 },
        ])('odrzuca pustą lub nieukończoną paletę', async ({ pallet, hasItems, notReadyItems }) => {
            repository.findPalletForOrder.mockResolvedValue(pallet);
            await expect(service.markPalletReady(1, 10, user)).rejects.toMatchObject({ statusCode: 409, details: { hasItems, notReadyItems } });
            expect(effects.transaction).not.toHaveBeenCalled();
        });

        it('potwierdza gotowość po ponownej walidacji w transakcji i uruchamia automatyzację', async () => {
            await service.markPalletReady(1, 10, user, 'client-1');
            expect(repository.findPalletById).toHaveBeenCalledWith(10, transaction);
            expect(repository.updatePallet).toHaveBeenCalledWith(10, { statusId: 6, ready: true, readyForTransportAt: testDate, finishedAt: testDate }, transaction);
            expect(effects.transports).toHaveBeenCalledWith(transaction, { departmentId: 1, createdById: 1 });
            expect(effects.ready).toHaveBeenCalledWith(1, 10, { id: 1, username: 'jan' }, 'client-1');
        });

        it('ponowne zatwierdzenie wykryte w transakcji blokuje zapis i zdarzenia', async () => {
            repository.findPalletById.mockResolvedValue(makePallet({ workflowStatus: makeStatus({ code: 'waiting_for_driver_pickup' }) }));
            await expect(service.markPalletReady(1, 10, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updatePallet).not.toHaveBeenCalled();
            expect(effects.ready).not.toHaveBeenCalled();
        });

        it('nie zatwierdza palety odpiętej od zamówienia przed odczytem w transakcji', async () => {
            repository.findPalletById.mockResolvedValue(makePallet({ assignments: [] }));
            await expect(service.markPalletReady(1, 10, user)).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.updatePallet).not.toHaveBeenCalled();
        });

        it('nie rozsyła gotowości po błędzie automatyzacji transportów', async () => {
            const error = new Error('Błąd automatyzacji');
            effects.transports.mockRejectedValue(error);
            await expect(service.markPalletReady(1, 10, user)).rejects.toBe(error);
            expect(effects.ready).not.toHaveBeenCalled();
            expect(effects.warehouse).not.toHaveBeenCalled();
        });
    });

    describe('assignItemPallet', () => {
        it('null odpina pozycję i powiadamia dotychczasową paletę', async () => {
            repository.findOrderItemsByIds.mockResolvedValue([makeOrderItem({ palletId: 10, pallet: makePallet() })]);
            await service.assignItemPallet(1, 2, { palletId: null }, user);
            expect(repository.assignOrderItemToPallet).toHaveBeenCalledExactlyOnceWith(1, 2, null);
            expect(effects.contents).toHaveBeenCalledWith(1, [10, 0], [2], { id: 1, username: 'jan' }, undefined);
        });

        it('odrzuca nieaktualną wersję pozycji', async () => {
            await expect(service.assignItemPallet(1, 2, { palletId: 10, expectedUpdatedAt: '2025-01-01T00:00:00.000Z' }, user))
                .rejects.toMatchObject({ statusCode: 409, details: { updatedAt: testDate.toISOString() } });
            expect(repository.assignOrderItemToPallet).not.toHaveBeenCalled();
        });

        it('nie pozwala zabrać pozycji z ukończonej palety', async () => {
            repository.findOrderItemsByIds.mockResolvedValue([makeOrderItem({ palletId: 11, pallet: makePallet({ workflowStatus: makeStatus({ code: 'waiting_for_driver_pickup' }) }) })]);
            await expect(service.assignItemPallet(1, 2, { palletId: 10 }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.assignOrderItemToPallet).not.toHaveBeenCalled();
        });
    });

    describe('setPalletItems', () => {
        it('usuwa duplikaty ID, a pustą listę traktuje jako odpięcie wszystkich pozycji zamówienia', async () => {
            await service.setPalletItems(1, 10, { itemIds: [2, 2] }, user);
            expect(repository.setOrderPalletItems).toHaveBeenCalledWith(1, 10, [2]);
            repository.findOrderItemsByIds.mockResolvedValue([]);
            await service.setPalletItems(1, 10, { itemIds: [] }, user);
            expect(repository.setOrderPalletItems).toHaveBeenLastCalledWith(1, 10, []);
        });

        it('odrzuca pozycje spoza zamówienia przed zapisem', async () => {
            repository.findOrderItemsByIds.mockResolvedValue([]);
            await expect(service.setPalletItems(1, 10, { itemIds: [99] }, user)).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.setOrderPalletItems).not.toHaveBeenCalled();
        });
    });

    describe('importPallet', () => {
        it.each(['alreadyAssigned', 'notImportable', 'noWarehouse'] as const)('odrzuca import: %s', async (reason) => {
            if (reason === 'alreadyAssigned') repository.isPalletAssignedToOrder.mockResolvedValue(true);
            if (reason === 'notImportable') repository.findImportablePalletForOrder.mockResolvedValue(null);
            if (reason === 'noWarehouse') repository.findOrderContext.mockResolvedValue(makeOrder({ sourceWarehouseOrderId: null, sourceWarehouseOrder: null }));
            await expect(service.importPallet(1, { palletId: 10 }, user)).rejects.toMatchObject({ statusCode: reason === 'notImportable' ? 404 : 409 });
            expect(repository.assignPalletToOrder).not.toHaveBeenCalled();
        });

        it('import tworzy przypisanie do istniejącej palety, bez tworzenia kopii', async () => {
            await service.importPallet(1, { palletId: 10 }, user);
            expect(repository.assignPalletToOrder).toHaveBeenCalledExactlyOnceWith(1, 10, 1);
            expect(repository.createOrderPallet).not.toHaveBeenCalled();
        });
    });

    it.each([
        makePallet({ items: [makeOrderItem()] }), makePallet({ warehouseItems: [makeWarehouseItem()] }),
    ])('nie usuwa palety zawierającej pozycje działowe lub magazynowe', async (pallet) => {
        repository.findPalletForOrder.mockResolvedValue(pallet);
        await expect(service.deletePallet(1, 10, user)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.deletePallet).not.toHaveBeenCalled();
    });
});
