import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderItemsRepository } from '../repository/orderItems.repository.js';
import type { ProductsRepository } from '../../products/repository/products.repository.js';
import { OrderItemsService } from '../services/orderItems.service.js';
import { orderStatusCodes } from '../constants/orders.const.js';
import { makeItem, makeOrder, makeStatus, testDate, user } from './orders.fixtures.js';

const repository = vi.hoisted(() => ({
    findOrderDepartment: vi.fn<OrderItemsRepository['findOrderDepartment']>(),
    findItemById: vi.fn<OrderItemsRepository['findItemById']>(),
    findItemsByOrderIds: vi.fn<OrderItemsRepository['findItemsByOrderIds']>(),
    findActiveMachine: vi.fn<OrderItemsRepository['findActiveMachine']>(),
    laserExists: vi.fn<OrderItemsRepository['laserExists']>(),
    userExists: vi.fn<OrderItemsRepository['userExists']>(),
    findStatusByCode: vi.fn<OrderItemsRepository['findStatusByCode']>(),
    findLaserStatusByCode: vi.fn<OrderItemsRepository['findLaserStatusByCode']>(),
    findWarehouseItemStatusByCode: vi.fn<OrderItemsRepository['findWarehouseItemStatusByCode']>(),
    updateItem: vi.fn<OrderItemsRepository['updateItem']>(),
    updateItemStatus: vi.fn<OrderItemsRepository['updateItemStatus']>(),
    updateItemLaserStatus: vi.fn<OrderItemsRepository['updateItemLaserStatus']>(),
    updateSourceWarehouseItemStatus: vi.fn<OrderItemsRepository['updateSourceWarehouseItemStatus']>(),
    assignMachineToUnassignedItems: vi.fn<OrderItemsRepository['assignMachineToUnassignedItems']>(),
}));
const products = vi.hoisted(() => ({
    findOrderItemReferences: vi.fn<ProductsRepository['findOrderItemReferences']>(),
    findShortageReferences: vi.fn<ProductsRepository['findShortageReferences']>(),
}));
const events = vi.hoisted(() => ({ updated: vi.fn(), completed: vi.fn(), changed: vi.fn(), warehouse: vi.fn(), product: vi.fn() }));

vi.mock('../repository/orderItems.repository.js', () => ({
    OrderItemsRepository: class {
        findOrderDepartment = repository.findOrderDepartment;
        findItemById = repository.findItemById;
        findItemsByOrderIds = repository.findItemsByOrderIds;
        findActiveMachine = repository.findActiveMachine;
        laserExists = repository.laserExists;
        userExists = repository.userExists;
        findStatusByCode = repository.findStatusByCode;
        findLaserStatusByCode = repository.findLaserStatusByCode;
        findWarehouseItemStatusByCode = repository.findWarehouseItemStatusByCode;
        updateItem = repository.updateItem;
        updateItemStatus = repository.updateItemStatus;
        updateItemLaserStatus = repository.updateItemLaserStatus;
        updateSourceWarehouseItemStatus = repository.updateSourceWarehouseItemStatus;
        assignMachineToUnassignedItems = repository.assignMachineToUnassignedItems;
    },
}));
vi.mock('../../products/repository/products.repository.js', () => ({
    ProductsRepository: class {
        findOrderItemReferences = products.findOrderItemReferences;
        findShortageReferences = products.findShortageReferences;
    },
}));
vi.mock('../sockets/orderItemSockets.js', () => ({
    broadcastOrderItemUpdated: events.updated, broadcastOrderItemCompleted: events.completed, broadcastOrderItemsChanged: events.changed,
}));
vi.mock('../../warehouse/sockets/warehouseSockets.js', () => ({ broadcastWarehouseChange: events.warehouse }));
vi.mock('../../products/sockets/productSockets.ts', () => ({ broadcastProductModified: events.product }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new OrderItemsService();

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findOrderDepartment.mockResolvedValue(makeOrder());
    repository.findItemById.mockResolvedValue(makeItem());
    repository.findActiveMachine.mockResolvedValue({ id: 4, type: 'LASER' });
    repository.laserExists.mockResolvedValue(true);
    repository.userExists.mockResolvedValue(true);
    repository.findStatusByCode.mockResolvedValue(makeStatus());
    repository.findLaserStatusByCode.mockResolvedValue(makeStatus({ id: 6, scope: 'laser', code: 'LASER_CUT' }));
    repository.findWarehouseItemStatusByCode.mockResolvedValue(makeStatus({ id: 7 }));
    repository.updateItem.mockResolvedValue(makeItem());
    repository.updateItemStatus.mockResolvedValue(makeItem());
    repository.updateItemLaserStatus.mockResolvedValue(makeItem());
    repository.assignMachineToUnassignedItems.mockResolvedValue([{ id: 2 }]);
    products.findOrderItemReferences.mockResolvedValue([{ orderId: 1, itemId: 2 }]);
    products.findShortageReferences.mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe('OrderItemsService', () => {
    describe.each([
        { name: 'patchItem', run: (expectedUpdatedAt?: string) => service.patchItem(1, 2, { notes: 'Notatka', expectedUpdatedAt }, user) },
        { name: 'patchItemStatus', run: (expectedUpdatedAt?: string) => service.patchItemStatus(1, 2, { status: 'DONE', expectedUpdatedAt }, user) },
        { name: 'patchItemLaserStatus', run: (expectedUpdatedAt?: string) => service.patchItemLaserStatus(1, 2, { laserStatus: 'LASER_CUT', expectedUpdatedAt }, user) },
    ])('$name — zabezpieczenia', ({ run }) => {
        it.each([
            { order: null, code: 404 },
            { order: makeOrder({ department: { ...makeOrder().department, slug: 'other' } }), code: 403 },
            { order: makeOrder({ isArchived: true }), code: 409 },
            { order: makeOrder({ workflowStatus: makeStatus({ code: orderStatusCodes.sentToWarehouse }) }), code: 409 },
        ])('blokuje niedozwoloną operację ($code)', async ({ order, code }) => {
            repository.findOrderDepartment.mockResolvedValue(order);

            await expect(run()).rejects.toMatchObject({ statusCode: code });
            expect(repository.updateItem).not.toHaveBeenCalled();
            expect(repository.updateItemStatus).not.toHaveBeenCalled();
            expect(repository.updateItemLaserStatus).not.toHaveBeenCalled();
            expect(events.updated).not.toHaveBeenCalled();
        });

        it('odrzuca nieistniejącą pozycję tego zamówienia', async () => {
            repository.findItemById.mockResolvedValue(null);

            await expect(run()).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.findItemById).toHaveBeenCalledWith(1, 2);
        });

        it('odrzuca nieaktualną wersję pozycji przed zapisem', async () => {
            await expect(run('2025-12-31T10:00:00.000Z')).rejects.toMatchObject({
                statusCode: 409, details: { updatedAt: testDate.toISOString() },
            });
            expect(repository.updateItem).not.toHaveBeenCalled();
            expect(repository.updateItemStatus).not.toHaveBeenCalled();
            expect(repository.updateItemLaserStatus).not.toHaveBeenCalled();
        });

        it('akceptuje zgodną wersję pozycji', async () => {
            await expect(run(testDate.toISOString())).resolves.toMatchObject({ id: 2 });
        });
    });

    describe.each([
        { name: 'patchItem', write: 'updateItem', run: (status: string | null) => service.patchItem(1, 2, { status }, user, 'client-1') },
        { name: 'patchItemStatus', write: 'updateItemStatus', run: (status: string | null) => service.patchItemStatus(1, 2, { status }, user, 'client-1') },
    ] as const)('$name — workflow statusów', ({ write, run }) => {
        it('ukończenie zapisuje autora i datę oraz synchronizuje magazyn', async () => {
            await run('DONE');

            expect(repository[write]).toHaveBeenCalledWith(1, 2, expect.objectContaining({ statusId: 5, finishedAt: testDate, finishedById: 1 }));
            expect(repository.findStatusByCode).toHaveBeenCalledWith('DONE', 1);
            expect(repository.findWarehouseItemStatusByCode).toHaveBeenCalledWith('PRODUCTION_READY');
            expect(repository.updateSourceWarehouseItemStatus).toHaveBeenCalledWith({ sourceWarehouseOrderItemId: 30, statusId: 7, onlyWhenProductionReady: false });
            expect(events.completed).toHaveBeenCalledExactlyOnceWith('production', 1, 2, { id: 1, username: 'jan' }, 'client-1');
            expect(events.warehouse).toHaveBeenCalledWith(expect.objectContaining({ warehouseOrderId: 20, departmentOrderIds: [1] }));
        });

        it('ponowne ustawienie statusu końcowego nie rozsyła ponownie ukończenia', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ workflowStatus: makeStatus() }));

            await run('DONE');

            expect(events.completed).not.toHaveBeenCalled();
            expect(events.warehouse).not.toHaveBeenCalled();
        });

        it('usunięcie statusu czyści ukończenie i warunkowo cofa status magazynowy', async () => {
            await run(null);

            expect(repository[write]).toHaveBeenCalledWith(1, 2, expect.objectContaining({ statusId: null, finishedAt: null, finishedById: null }));
            expect(repository.findWarehouseItemStatusByCode).toHaveBeenCalledWith('IN_PRODUCTION');
            expect(repository.updateSourceWarehouseItemStatus).toHaveBeenCalledWith(expect.objectContaining({ onlyWhenProductionReady: true }));
        });

        it('status cięcia wymaga przypisanej maszyny', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ laserId: null, laser: null }));
            repository.findStatusByCode.mockResolvedValue(makeStatus({ isCutStatus: true, isTerminal: false }));

            await expect(run('CUT')).rejects.toMatchObject({ statusCode: 400 });
            expect(repository[write]).not.toHaveBeenCalled();
        });

        it('status cięcia odrzuca przypisaną, ale nieaktywną maszynę', async () => {
            repository.findActiveMachine.mockResolvedValue(null);
            repository.findStatusByCode.mockResolvedValue(makeStatus({ isCutStatus: true, isTerminal: false }));

            await expect(run('CUT')).rejects.toMatchObject({ statusCode: 400 });
            expect(repository[write]).not.toHaveBeenCalled();
        });

        it.each(['LASER', 'GUILLOTINE'] as const)('status cięcia dla %s ustawia właściwy workflow', async (type) => {
            repository.findActiveMachine.mockResolvedValue({ id: 4, type });
            repository.findStatusByCode.mockResolvedValue(makeStatus({ isCutStatus: true, isTerminal: false }));

            await run('CUT');

            expect(repository[write]).toHaveBeenCalledWith(1, 2, expect.objectContaining({
                cutAt: testDate, finishedAt: null, laserStatusId: type === 'LASER' ? 6 : undefined,
            }));
            if (type === 'GUILLOTINE') expect(repository.findLaserStatusByCode).not.toHaveBeenCalled();
        });

        it('odrzuca nieistniejący status bez zapisu', async () => {
            repository.findStatusByCode.mockResolvedValue(null);

            await expect(run('UNKNOWN')).rejects.toMatchObject({ statusCode: 400 });
            expect(repository[write]).not.toHaveBeenCalled();
        });

        it('nie synchronizuje magazynu ani nie rozsyła zdarzeń po błędzie zapisu', async () => {
            const error = new Error('Błąd zapisu');
            repository[write].mockRejectedValue(error);

            await expect(run('DONE')).rejects.toBe(error);
            expect(repository.updateSourceWarehouseItemStatus).not.toHaveBeenCalled();
            expect(events.updated).not.toHaveBeenCalled();
        });
    });

    describe('patchItem', () => {
        it('zmiana notatki pozostawia workflow i wymiary produktu bez zmian', async () => {
            await service.patchItem(1, 2, { notes: 'Nowa' }, user);

            expect(repository.updateItem).toHaveBeenCalledWith(1, 2, expect.objectContaining({ statusId: undefined, finishedAt: undefined, manualDimensions: undefined }));
            expect(repository.updateSourceWarehouseItemStatus).not.toHaveBeenCalled();
            expect(events.product).not.toHaveBeenCalled();
        });

        it('zmiana ręcznych wymiarów powiadamia odbiorców zmian produktu', async () => {
            await service.patchItem(1, 2, { manualDimensions: '10x20' }, user, 'client-1');

            expect(events.product).toHaveBeenCalledWith(expect.objectContaining({ productId: 3, orderItems: [{ orderId: 1, itemId: 2 }], options: { sourceClientId: 'client-1' } }));
            expect(repository.updateSourceWarehouseItemStatus).not.toHaveBeenCalled();
        });

        it('odrzuca przypisanie nieistniejącego użytkownika', async () => {
            repository.userExists.mockResolvedValue(false);

            await expect(service.patchItem(1, 2, { assignedToId: 99 }, user)).rejects.toMatchObject({ statusCode: 400 });
            expect(repository.updateItem).not.toHaveBeenCalled();
        });
    });

    describe('patchItemLaserStatus', () => {
        it('nie nadpisuje już zapisanej daty cięcia', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ cutAt: testDate }));

            await service.patchItemLaserStatus(1, 2, { laserStatus: 'LASER_CUT' }, user);

            expect(repository.updateItemLaserStatus).toHaveBeenCalledWith(1, 2, { laserStatusId: 6, cutAt: undefined });
        });

        it('uzupełnia brakującą datę cięcia przy statusie końcowym', async () => {
            await service.patchItemLaserStatus(1, 2, { laserStatus: 'LASER_CUT' }, user);

            expect(repository.updateItemLaserStatus).toHaveBeenCalledWith(1, 2, { laserStatusId: 6, cutAt: testDate });
        });

        it('odrzuca nieaktywny lub nieistniejący laser', async () => {
            repository.laserExists.mockResolvedValue(false);

            await expect(service.patchItemLaserStatus(1, 2, { laserStatus: 'LASER_CUT' }, user)).rejects.toMatchObject({ statusCode: 400 });
            expect(repository.updateItemLaserStatus).not.toHaveBeenCalled();
        });
    });

    describe('assignMachineToUnassignedItems', () => {
        it('zwraca liczbę zmienionych pozycji i powiadamia tylko o ich ID', async () => {
            await expect(service.assignMachineToUnassignedItems(1, { machineId: 4 }, user, 'client-1')).resolves.toEqual({ assignedCount: 1 });
            expect(repository.assignMachineToUnassignedItems).toHaveBeenCalledWith(1, 4);
            expect(events.changed).toHaveBeenCalledWith(1, [2], { id: 1, username: 'jan' }, { sourceClientId: 'client-1' });
        });

        it('nie przypisuje nieaktywnej maszyny', async () => {
            repository.findActiveMachine.mockResolvedValue(null);

            await expect(service.assignMachineToUnassignedItems(1, { machineId: 4 }, user)).rejects.toMatchObject({ statusCode: 400 });
            expect(repository.assignMachineToUnassignedItems).not.toHaveBeenCalled();
        });
    });

    it('nie pobiera zbiorczo pozycji, jeśli choć jedno zamówienie należy do obcego działu', async () => {
        repository.findOrderDepartment.mockImplementation(async (id) => makeOrder({ department: { ...makeOrder().department, slug: id === 1 ? 'production' : 'other' } }));

        await expect(service.getItemsByOrderIds([1, 2], user)).rejects.toMatchObject({ statusCode: 403 });
        expect(repository.findItemsByOrderIds).not.toHaveBeenCalled();
    });
});
