import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarehouseOrdersRepository } from '../../warehouse/repository/warehouseOrders.repository.js';
import type { PalletsRepository } from '../repository/pallets.repository.js';
import { WarehousePalletsService } from '../services/warehousePallets.service.js';
import { makeOrderItem, makePallet, makeStatus, makeWarehouse, makeWarehouseItem, makeWarehouseOrder, testDate, user } from './pallets.fixtures.js';

const repository = vi.hoisted(() => ({
    findWarehouseContext: vi.fn<PalletsRepository['findWarehouseContext']>(),
    findPalletForWarehouseOrder: vi.fn<PalletsRepository['findPalletForWarehouseOrder']>(),
    findPalletsForWarehouseOrder: vi.fn<PalletsRepository['findPalletsForWarehouseOrder']>(),
    findStatusByCode: vi.fn<PalletsRepository['findStatusByCode']>(),
    findWarehouseItemStatusByCode: vi.fn<PalletsRepository['findWarehouseItemStatusByCode']>(),
    findWarehouseOrderStatusByCode: vi.fn<PalletsRepository['findWarehouseOrderStatusByCode']>(),
    updatePallet: vi.fn<PalletsRepository['updatePallet']>(),
    deletePallet: vi.fn<PalletsRepository['deletePallet']>(),
    findWarehouseItem: vi.fn<PalletsRepository['findWarehouseItem']>(),
    findDepartmentOrderItem: vi.fn<PalletsRepository['findDepartmentOrderItem']>(),
    addWarehouseItemToPallet: vi.fn<PalletsRepository['addWarehouseItemToPallet']>(),
    removeWarehouseItemFromPallet: vi.fn<PalletsRepository['removeWarehouseItemFromPallet']>(),
    assignOrderItemToPallet: vi.fn<PalletsRepository['assignOrderItemToPallet']>(),
    warehouseOrderHasDepartmentOrder: vi.fn<PalletsRepository['warehouseOrderHasDepartmentOrder']>(),
    hasOrderItemsOnPallet: vi.fn<PalletsRepository['hasOrderItemsOnPallet']>(),
    assignPalletToOrder: vi.fn<PalletsRepository['assignPalletToOrder']>(),
    unassignOrderPallet: vi.fn<PalletsRepository['unassignOrderPallet']>(),
    finalizeWarehousePalletsTransport: vi.fn<PalletsRepository['finalizeWarehousePalletsTransport']>(),
    finalizeWarehouseNoPalletsTransport: vi.fn<PalletsRepository['finalizeWarehouseNoPalletsTransport']>(),
}));
const warehouse = vi.hoisted(() => ({ findOrderById: vi.fn<WarehouseOrdersRepository['findOrderById']>() }));
const broadcast = vi.hoisted(() => vi.fn());
vi.mock('../repository/pallets.repository.js', () => ({
    PalletsRepository: class {
        findWarehouseContext = repository.findWarehouseContext;
        findPalletForWarehouseOrder = repository.findPalletForWarehouseOrder;
        findPalletsForWarehouseOrder = repository.findPalletsForWarehouseOrder;
        findStatusByCode = repository.findStatusByCode;
        findWarehouseItemStatusByCode = repository.findWarehouseItemStatusByCode;
        findWarehouseOrderStatusByCode = repository.findWarehouseOrderStatusByCode;
        updatePallet = repository.updatePallet;
        deletePallet = repository.deletePallet;
        findWarehouseItem = repository.findWarehouseItem;
        findDepartmentOrderItem = repository.findDepartmentOrderItem;
        addWarehouseItemToPallet = repository.addWarehouseItemToPallet;
        removeWarehouseItemFromPallet = repository.removeWarehouseItemFromPallet;
        assignOrderItemToPallet = repository.assignOrderItemToPallet;
        warehouseOrderHasDepartmentOrder = repository.warehouseOrderHasDepartmentOrder;
        hasOrderItemsOnPallet = repository.hasOrderItemsOnPallet;
        assignPalletToOrder = repository.assignPalletToOrder;
        unassignOrderPallet = repository.unassignOrderPallet;
        finalizeWarehousePalletsTransport = repository.finalizeWarehousePalletsTransport;
        finalizeWarehouseNoPalletsTransport = repository.finalizeWarehouseNoPalletsTransport;
    },
}));
vi.mock('../../warehouse/repository/warehouseOrders.repository.js', () => ({ WarehouseOrdersRepository: class { findOrderById = warehouse.findOrderById; } }));
vi.mock('../../statuses/repository/statuses.repository.js', () => ({ StatusesRepository: class {} }));
vi.mock('../../warehouse/sockets/warehouseSockets.js', () => ({ broadcastWarehouseChange: broadcast }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new WarehousePalletsService();
const readyInput = { status: 'waiting_for_driver_pickup' } as const;
beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findWarehouseContext.mockResolvedValue(makeWarehouse());
    repository.findPalletForWarehouseOrder.mockResolvedValue(makePallet({ ownerDepartmentId: null, assignments: [] }));
    repository.findPalletsForWarehouseOrder.mockResolvedValue([makePallet()]);
    repository.findStatusByCode.mockImplementation(async (code) => makeStatus({ id: 6, code }));
    repository.findWarehouseItemStatusByCode.mockImplementation(async (code) => makeStatus({ id: 7, code }));
    repository.findWarehouseOrderStatusByCode.mockResolvedValue(makeStatus({ id: 8, code: 'WAITING_FOR_TRANSPORT' }));
    repository.updatePallet.mockResolvedValue(makePallet());
    repository.findWarehouseItem.mockResolvedValue(makeWarehouseItem());
    repository.findDepartmentOrderItem.mockResolvedValue(makeOrderItem());
    repository.addWarehouseItemToPallet.mockResolvedValue(makeWarehouseItem());
    repository.removeWarehouseItemFromPallet.mockResolvedValue(makeWarehouseItem());
    repository.warehouseOrderHasDepartmentOrder.mockResolvedValue(true);
    repository.hasOrderItemsOnPallet.mockResolvedValue(false);
    warehouse.findOrderById.mockResolvedValue(makeWarehouseOrder());
});
afterEach(() => vi.useRealTimers());

describe('WarehousePalletsService', () => {
    describe.each([
        { name: 'patchPallet', run: () => service.patchPallet(20, 10, { weight: 30 }, user) },
        { name: 'deletePallet', run: () => service.deletePallet(20, 10, user) },
        { name: 'addItem', run: () => service.addItem(20, 10, { itemId: 30 }, user) },
    ])('$name — etap zamówienia', ({ run }) => {
        it.each([
            { order: null, code: 404 }, { order: makeWarehouse({ orderType: 'SMALL' }), code: 409 },
            { order: makeWarehouse({ workflowStatus: makeStatus({ code: 'SHIPPED' }) }), code: 409 },
        ])('blokuje niedozwoloną operację ($code)', async ({ order, code }) => {
            repository.findWarehouseContext.mockResolvedValue(order);
            await expect(run()).rejects.toMatchObject({ statusCode: code });
            expect(repository.updatePallet).not.toHaveBeenCalled();
            expect(repository.deletePallet).not.toHaveBeenCalled();
            expect(repository.addWarehouseItemToPallet).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });
    });

    describe('patchPallet', () => {
        it('zmiana danych bez statusu nie nadpisuje dat ani gotowości', async () => {
            await service.patchPallet(20, 10, { weight: 30 }, user);
            expect(repository.updatePallet).toHaveBeenCalledExactlyOnceWith(10, { weight: 30 });
            expect(repository.findStatusByCode).not.toHaveBeenCalled();
        });

        it('dostawa uzupełnia daty i autora odbioru oraz doręczenia', async () => {
            await service.patchPallet(20, 10, { status: 'delivered_by_driver' }, user);
            expect(repository.updatePallet).toHaveBeenCalledWith(10, expect.objectContaining({
                ready: true, readyForTransportAt: testDate, finishedAt: testDate,
                pickedUpAt: testDate, pickedUpById: 1, deliveredAt: testDate, deliveredById: 1,
            }));
        });

        it('cofnięcie do pracy czyści daty i autorów transportu', async () => {
            repository.findPalletForWarehouseOrder.mockResolvedValue(makePallet({ workflowStatus: makeStatus({ code: 'delivered_by_driver' }) }));
            await service.patchPallet(20, 10, { status: 'in_progress' }, user);
            expect(repository.updatePallet).toHaveBeenCalledWith(10, expect.objectContaining({
                ready: false, readyForTransportAt: null, finishedAt: null,
                pickedUpAt: null, pickedUpById: null, deliveredAt: null, deliveredById: null,
            }));
        });
    });

    describe('patchPalletStatus', () => {
        it.each([
            makePallet({ ownerDepartmentId: 1 }), makePallet({ ownerDepartmentId: null }),
            makePallet({ ownerDepartmentId: null, warehouseItems: [makeWarehouseItem({ workflowStatus: makeStatus() })] }),
        ])('odrzuca paletę działową, pustą lub nieukończoną', async (pallet) => {
            repository.findPalletForWarehouseOrder.mockResolvedValue(pallet);
            await expect(service.patchPalletStatus(20, 10, readyInput, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updatePallet).not.toHaveBeenCalled();
        });

        it('zatwierdza ukończoną paletę magazynową', async () => {
            repository.findPalletForWarehouseOrder.mockResolvedValue(makePallet({ ownerDepartmentId: null, warehouseItems: [makeWarehouseItem()] }));
            await service.patchPalletStatus(20, 10, readyInput, user);
            expect(repository.updatePallet).toHaveBeenCalledWith(10, { statusId: 6, ready: true, readyForTransportAt: testDate, finishedAt: testDate });
        });
    });

    it.each([
        makePallet({ items: [makeOrderItem()] }), makePallet({ warehouseItems: [makeWarehouseItem()] }), makePallet(),
    ])('nie usuwa palety z zawartością lub przypisaniem do działu', async (pallet) => {
        repository.findPalletForWarehouseOrder.mockResolvedValue(pallet);
        await expect(service.deletePallet(20, 10, user)).rejects.toMatchObject({ statusCode: 409 });
        expect(repository.deletePallet).not.toHaveBeenCalled();
    });

    describe('przypisania pozycji', () => {
        it('podczas zbierania dodanie pozycji ustawia status zebrany', async () => {
            await service.addItem(20, 10, { itemId: 30 }, user);
            expect(repository.addWarehouseItemToPallet).toHaveBeenCalledWith({ itemId: 30, palletId: 10, collectedStatusId: 7 });
            expect(repository.assignOrderItemToPallet).not.toHaveBeenCalled();
        });

        it('podczas produkcji braków dodanie pozycji zmienia tylko przypisanie działowe', async () => {
            repository.findWarehouseContext.mockResolvedValue(makeWarehouse({ workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }) }));
            await service.addItem(20, 10, { itemId: 30 }, user);
            expect(repository.assignOrderItemToPallet).toHaveBeenCalledWith(1, 2, 10);
            expect(repository.addWarehouseItemToPallet).not.toHaveBeenCalled();
        });

        it('nie pozwala zabrać już przypisanej pozycji', async () => {
            repository.findWarehouseItem.mockResolvedValue(makeWarehouseItem({ palletId: 11 }));
            await expect(service.addItem(20, 10, { itemId: 30 }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.addWarehouseItemToPallet).not.toHaveBeenCalled();
        });

        it('odpięcie podczas zbierania przywraca status niezebrany', async () => {
            repository.findWarehouseItem.mockResolvedValue(makeWarehouseItem({ palletId: 10 }));
            await service.removeItem(20, 10, 30, user);
            expect(repository.findWarehouseItemStatusByCode).toHaveBeenCalledWith('NOT_COLLECTED');
            expect(repository.removeWarehouseItemFromPallet).toHaveBeenCalledWith({ itemId: 30, notCollectedStatusId: 7 });
            expect(broadcast).toHaveBeenCalledOnce();
            expect(repository.removeWarehouseItemFromPallet.mock.invocationCallOrder[0]).toBeLessThan(broadcast.mock.invocationCallOrder[0]!);
        });

        // Regresja: zdarzenie nie może ogłaszać zmiany przed weryfikacją i zapisem.
        it('nie rozsyła zmiany przy próbie odpięcia pozycji z innej palety', async () => {
            repository.findWarehouseItem.mockResolvedValue(makeWarehouseItem({ palletId: 11 }));
            await expect(service.removeItem(20, 10, 30, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.removeWarehouseItemFromPallet).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });

        it('nie rozsyła zmiany, jeśli zapis odpięcia pozycji się nie powiedzie', async () => {
            repository.findWarehouseItem.mockResolvedValue(makeWarehouseItem({ palletId: 10 }));
            const error = new Error('Błąd odpięcia');
            repository.removeWarehouseItemFromPallet.mockRejectedValue(error);
            await expect(service.removeItem(20, 10, 30, user)).rejects.toBe(error);
            expect(broadcast).not.toHaveBeenCalled();
        });
    });

    describe('przypisania działowe', () => {
        it('przypisanie wymaga zalogowania', async () => {
            await expect(service.assignPalletToDepartmentOrder(20, 10, 1, undefined)).rejects.toMatchObject({ statusCode: 401 });
            expect(repository.assignPalletToOrder).not.toHaveBeenCalled();
        });

        it('odrzuca zamówienie działowe z innego zamówienia magazynowego', async () => {
            repository.warehouseOrderHasDepartmentOrder.mockResolvedValue(false);
            await expect(service.assignPalletToDepartmentOrder(20, 10, 99, user)).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.assignPalletToOrder).not.toHaveBeenCalled();
        });

        it('nie odpina działu, który ma pozycje na palecie', async () => {
            repository.hasOrderItemsOnPallet.mockResolvedValue(true);
            await expect(service.removePalletDepartmentOrderAssignment(20, 10, 1, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.unassignOrderPallet).not.toHaveBeenCalled();
        });

        it('pozycje innego działu nie blokują usunięcia pustego przypisania', async () => {
            repository.findPalletForWarehouseOrder.mockResolvedValue(makePallet({ items: [makeOrderItem({ orderId: 2 })] }));
            await service.removePalletDepartmentOrderAssignment(20, 10, 1, user);
            expect(repository.unassignOrderPallet).toHaveBeenCalledExactlyOnceWith(1, 10);
            expect(repository.deletePallet).not.toHaveBeenCalled();
        });
    });

    describe('wagi transportowe', () => {
        beforeEach(() => repository.findWarehouseContext.mockResolvedValue(makeWarehouse({ workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }) })));

        it.each([{ pallets: [] }, { pallets: [{ palletId: 99, manualWeightKg: 20 }] }])('odrzuca brakujące lub obce palety', async ({ pallets }) => {
            await expect(service.finalizePalletsTransport(20, { pallets }, user)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.finalizeWarehousePalletsTransport).not.toHaveBeenCalled();
        });

        it('przekazuje komplet wag dla istniejących palet', async () => {
            const pallets = [{ palletId: 10, manualWeightKg: 40 }];
            await service.finalizePalletsTransport(20, { pallets }, user);
            expect(repository.finalizeWarehousePalletsTransport).toHaveBeenCalledWith({ orderId: 20, weights: pallets, waitingForTransportStatusId: 8 });
        });

        it('tryb bez palet przekazuje deklaracje wag bez porównywania liczby dotychczasowych palet', async () => {
            repository.findWarehouseContext.mockResolvedValue(makeWarehouse({ noContainers: true, workflowStatus: makeStatus({ code: 'IN_PRODUCTION_SHORTAGES' }) }));
            await service.finalizeNoPalletsTransport(20, { pallets: [{ manualWeightKg: 10 }, { manualWeightKg: 20 }] }, user);
            expect(repository.findPalletsForWarehouseOrder).not.toHaveBeenCalled();
            expect(repository.finalizeWarehouseNoPalletsTransport).toHaveBeenCalledWith({ orderId: 20, weights: [10, 20], initialPalletStatusId: 6, waitingForTransportStatusId: 8 });
        });

        it('przed zakończeniem produkcji nie zapisuje wag', async () => {
            repository.findWarehouseContext.mockResolvedValue(makeWarehouse());
            await expect(service.finalizePalletsTransport(20, { pallets: [{ palletId: 10, manualWeightKg: 20 }] }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.finalizeWarehousePalletsTransport).not.toHaveBeenCalled();
        });
    });
});
