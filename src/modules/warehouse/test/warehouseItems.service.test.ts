import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarehouseItemsRepository } from '../repository/warehouseItems.repository.js';
import { WarehouseItemsService } from '../services/warehouseItems.service.js';
import { makeDepartmentOrder, makeItem, makeStatus, user } from './warehouse.fixtures.js';

const repository = vi.hoisted(() => ({
    findItemById: vi.fn<WarehouseItemsRepository['findItemById']>(),
    findErrorItemById: vi.fn<WarehouseItemsRepository['findErrorItemById']>(),
    findStatusByCode: vi.fn<WarehouseItemsRepository['findStatusByCode']>(),
    findDepartmentOrderStatusByCode: vi.fn<WarehouseItemsRepository['findDepartmentOrderStatusByCode']>(),
    findLaserStatusByCode: vi.fn<WarehouseItemsRepository['findLaserStatusByCode']>(),
    findVirtualPalletId: vi.fn<WarehouseItemsRepository['findVirtualPalletId']>(),
    warehousePalletExists: vi.fn<WarehouseItemsRepository['warehousePalletExists']>(),
    warehousePackageExists: vi.fn<WarehouseItemsRepository['warehousePackageExists']>(),
    updateItemStatus: vi.fn<WarehouseItemsRepository['updateItemStatus']>(),
    deleteItem: vi.fn<WarehouseItemsRepository['deleteItem']>(),
    sendErrorItemToDepartment: vi.fn<WarehouseItemsRepository['sendErrorItemToDepartment']>(),
    addErrorItemToPallet: vi.fn<WarehouseItemsRepository['addErrorItemToPallet']>(),
}));
const broadcast = vi.hoisted(() => vi.fn());
vi.mock('../repository/warehouseItems.repository.js', () => ({
    WarehouseItemsRepository: class {
        findItemById = repository.findItemById;
        findErrorItemById = repository.findErrorItemById;
        findStatusByCode = repository.findStatusByCode;
        findDepartmentOrderStatusByCode = repository.findDepartmentOrderStatusByCode;
        findLaserStatusByCode = repository.findLaserStatusByCode;
        findVirtualPalletId = repository.findVirtualPalletId;
        warehousePalletExists = repository.warehousePalletExists;
        warehousePackageExists = repository.warehousePackageExists;
        updateItemStatus = repository.updateItemStatus;
        deleteItem = repository.deleteItem;
        sendErrorItemToDepartment = repository.sendErrorItemToDepartment;
        addErrorItemToPallet = repository.addErrorItemToPallet;
    },
}));
vi.mock('../../orders/sockets/orderItemSockets.js', () => ({ broadcastOrderItemsChanged: broadcast }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new WarehouseItemsService();
beforeEach(() => {
    vi.resetAllMocks();
    repository.findItemById.mockResolvedValue(makeItem());
    repository.findErrorItemById.mockResolvedValue(makeItem({ workflowStatus: makeStatus({ code: 'ERROR' }) }));
    repository.findStatusByCode.mockImplementation(async (code) => makeStatus({ id: 6, code }));
    repository.findDepartmentOrderStatusByCode.mockResolvedValue(makeStatus({ id: 7 }));
    repository.findLaserStatusByCode.mockResolvedValue(makeStatus({ id: 8 }));
    repository.findVirtualPalletId.mockResolvedValue(10);
    repository.warehousePalletExists.mockResolvedValue(true);
    repository.warehousePackageExists.mockResolvedValue(true);
    repository.updateItemStatus.mockResolvedValue(makeItem());
    repository.addErrorItemToPallet.mockResolvedValue(makeItem());
});

describe('WarehouseItemsService', () => {
    describe('collectItem', () => {
        it('przekazuje ilość częściową i zwraca pozostałą część pozycji', async () => {
            repository.updateItemStatus.mockResolvedValue(makeItem({ quantity: 6 }));
            await expect(service.collectItem(20, 30, { palletId: 10, quantity: 4 })).resolves.toMatchObject({ id: 30, quantity: 6 });
            expect(repository.updateItemStatus).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 'COLLECTED', quantity: 4, palletId: 10 }));
        });

        it('tryb bez palet ignoruje paletę wejściową i wybiera M01', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ warehouseOrder: { ...makeItem().warehouseOrder, noContainers: true } }));
            await service.collectItem(20, 30, { palletId: 99 });
            expect(repository.warehousePalletExists).toHaveBeenCalledWith(20, 10);
            expect(repository.updateItemStatus).toHaveBeenCalledWith(expect.objectContaining({ palletId: 10 }));
        });

        it('małe zamówienie używa paczki zamiast palety', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ warehouseOrder: { ...makeItem().warehouseOrder, orderType: 'SMALL' } }));
            await service.collectItem(20, 30, { packageId: 11, palletId: 99 });
            expect(repository.updateItemStatus).toHaveBeenCalledWith(expect.objectContaining({ palletId: null, packageId: 11 }));
            expect(repository.warehousePalletExists).not.toHaveBeenCalled();
        });

        // Regresja: paczki są nośnikiem małych zamówień; wejściowe packageId nie może trafić do zamówienia paletowego.
        it.each([false, true])('zamówienie paletowe nie przypisuje paczki z wejścia przy noContainers = %s', async (noContainers) => {
            repository.findItemById.mockResolvedValue(makeItem({ warehouseOrder: { ...makeItem().warehouseOrder, noContainers } }));
            await service.collectItem(20, 30, { palletId: 10, packageId: 99 });
            const update = repository.updateItemStatus.mock.calls[0]![0];
            expect(update.palletId).toBe(10);
            expect(update.packageId).toBeNull();
            expect(repository.warehousePackageExists).not.toHaveBeenCalled();
        });

        it.each([
            { reason: 'brak pozycji', code: 404, setup: () => repository.findItemById.mockResolvedValue(null), input: { palletId: 10 } },
            { reason: 'za duża ilość', code: 422, setup: () => {}, input: { palletId: 10, quantity: 11 } },
            { reason: 'brak palety', code: 409, setup: () => {}, input: {} },
            { reason: 'obca paleta', code: 404, setup: () => repository.warehousePalletExists.mockResolvedValue(false), input: { palletId: 99 } },
            { reason: 'brak M01', code: 409, setup: () => {
                repository.findItemById.mockResolvedValue(makeItem({ warehouseOrder: { ...makeItem().warehouseOrder, noContainers: true } }));
                repository.findVirtualPalletId.mockResolvedValue(null);
            }, input: {} },
            { reason: 'brak paczki', code: 422, setup: () => repository.findItemById.mockResolvedValue(makeItem({ warehouseOrder: { ...makeItem().warehouseOrder, orderType: 'SMALL' } })), input: {} },
            { reason: 'obca paczka', code: 404, setup: () => {
                repository.findItemById.mockResolvedValue(makeItem({ warehouseOrder: { ...makeItem().warehouseOrder, orderType: 'SMALL' } }));
                repository.warehousePackageExists.mockResolvedValue(false);
            }, input: { packageId: 99 } },
        ])('blokuje zapis: $reason', async ({ setup, input, code }) => {
            setup();
            await expect(service.collectItem(20, 30, input)).rejects.toMatchObject({ statusCode: code });
            expect(repository.updateItemStatus).not.toHaveBeenCalled();
        });
    });

    describe.each([
        { name: 'collectItem', currentCode: 'NOT_COLLECTED', run: () => service.collectItem(20, 30, { palletId: 10 }) },
        { name: 'uncollectItem', currentCode: 'COLLECTED', run: () => service.uncollectItem(20, 30) },
    ])('$name — stan pozycji', ({ currentCode, run }) => {
        it('odrzuca niewłaściwy etap zamówienia', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ workflowStatus: makeStatus({ code: currentCode }), warehouseOrder: { ...makeItem().warehouseOrder, workflowStatus: { code: 'SHIPPED' } } }));
            await expect(run()).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateItemStatus).not.toHaveBeenCalled();
        });

        it('odrzuca niewłaściwy status pozycji', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ workflowStatus: makeStatus({ code: 'IN_PRODUCTION' }) }));
            await expect(run()).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateItemStatus).not.toHaveBeenCalled();
        });

        it('odrzuca równoległą zmianę wykrytą przy zapisie', async () => {
            repository.findItemById.mockResolvedValue(makeItem({ workflowStatus: makeStatus({ code: currentCode }) }));
            repository.updateItemStatus.mockResolvedValue(null);
            await expect(run()).rejects.toMatchObject({ statusCode: 409 });
        });
    });

    it('cofnięcie zebrania ustawia status niezebrany bez przypisania nośnika', async () => {
        repository.findItemById.mockResolvedValue(makeItem({ workflowStatus: makeStatus({ code: 'COLLECTED' }), palletId: 10 }));
        await service.uncollectItem(20, 30);
        expect(repository.updateItemStatus).toHaveBeenCalledWith({ item: expect.any(Object), statusId: 6, statusCode: 'NOT_COLLECTED' });
    });

    describe('pozycje błędne', () => {
        it.each([null, 'item_status_changed'] as const)('odrzuca brak aktywnego zamówienia lub konflikt zapisu (%s)', async (result) => {
            repository.sendErrorItemToDepartment.mockResolvedValue(result);
            await expect(service.sendErrorItemToDepartment(20, 30, { createIfMissing: false })).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.sendErrorItemToDepartment).toHaveBeenCalledWith(expect.objectContaining({ createIfMissing: false }));
        });

        it('przekazuje flagę świadomego utworzenia zamówienia działowego', async () => {
            repository.sendErrorItemToDepartment.mockResolvedValue({
                item: makeItem(), created: true,
                departmentOrder: makeDepartmentOrder(),
            });
            await expect(service.sendErrorItemToDepartment(20, 30, { createIfMissing: true })).resolves.toMatchObject({ createdDepartmentOrder: true, departmentOrder: { id: 40 } });
            expect(repository.sendErrorItemToDepartment).toHaveBeenCalledWith(expect.objectContaining({ createIfMissing: true, departmentOrderStatusId: 7, laserStatusId: 8, warehouseInProductionStatusId: 6 }));
        });

        it('nie przypisuje pozycji błędnej do obcej palety', async () => {
            repository.warehousePalletExists.mockResolvedValue(false);
            await expect(service.addErrorItemToPallet(20, 30, { palletId: 99 })).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.addErrorItemToPallet).not.toHaveBeenCalled();
        });

        it('odrzuca równoległą zmianę pozycji błędnej', async () => {
            repository.addErrorItemToPallet.mockResolvedValue(null);
            await expect(service.addErrorItemToPallet(20, 30, { palletId: 10 })).rejects.toMatchObject({ statusCode: 409 });
        });

        it('akcje błędu wymagają statusu ERROR', async () => {
            repository.findErrorItemById.mockResolvedValue(makeItem());
            await expect(service.sendErrorItemToDepartment(20, 30, { createIfMissing: true })).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.sendErrorItemToDepartment).not.toHaveBeenCalled();
        });
    });

    describe('deleteItem', () => {
        it('po usunięciu grupuje sockety według zmienionych zamówień działowych', async () => {
            repository.deleteItem.mockResolvedValue([{ orderId: 40, itemId: 2 }, { orderId: 40, itemId: 3 }, { orderId: 41, itemId: 4 }]);
            await service.deleteItem(20, 30, user, 'client-1');
            expect(broadcast).toHaveBeenCalledTimes(2);
            expect(broadcast).toHaveBeenCalledWith(40, [2, 3], { id: 1, username: 'jan' }, { sourceClientId: 'client-1' });
            expect(broadcast).toHaveBeenCalledWith(41, [4], { id: 1, username: 'jan' }, { sourceClientId: 'client-1' });
        });

        it('nie rozsyła zmian po błędzie usuwania', async () => {
            const error = new Error('Błąd usuwania');
            repository.deleteItem.mockRejectedValue(error);
            await expect(service.deleteItem(20, 30, user)).rejects.toBe(error);
            expect(broadcast).not.toHaveBeenCalled();
        });
    });
});
