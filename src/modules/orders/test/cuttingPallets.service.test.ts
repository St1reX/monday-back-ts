import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CuttingPalletOrderItemContext, CuttingPalletsRepository } from '../repository/cuttingPallets.repository.js';
import { CuttingPalletsService } from '../services/cuttingPallets.service.js';
import { orderStatusCodes } from '../constants/orders.const.js';
import { makeCuttingPallet, makeItem, makeOrder, makeStatus, testDate, user } from './orders.fixtures.js';

const repository = vi.hoisted(() => ({
    findOrderContext: vi.fn<CuttingPalletsRepository['findOrderContext']>(),
    findPallet: vi.fn<CuttingPalletsRepository['findPallet']>(),
    createPallet: vi.fn<CuttingPalletsRepository['createPallet']>(),
    deletePallet: vi.fn<CuttingPalletsRepository['deletePallet']>(),
    findOrderItem: vi.fn<CuttingPalletsRepository['findOrderItem']>(),
    findItemAssignment: vi.fn<CuttingPalletsRepository['findItemAssignment']>(),
    findCutStatus: vi.fn<CuttingPalletsRepository['findCutStatus']>(),
    findLaserCutStatus: vi.fn<CuttingPalletsRepository['findLaserCutStatus']>(),
    assignItem: vi.fn<CuttingPalletsRepository['assignItem']>(),
    findOrderItemState: vi.fn<CuttingPalletsRepository['findOrderItemState']>(),
}));
const events = vi.hoisted(() => ({ pallet: vi.fn(), item: vi.fn() }));

vi.mock('../repository/cuttingPallets.repository.js', () => ({
    CuttingPalletsRepository: class {
        findOrderContext = repository.findOrderContext;
        findPallet = repository.findPallet;
        createPallet = repository.createPallet;
        deletePallet = repository.deletePallet;
        findOrderItem = repository.findOrderItem;
        findItemAssignment = repository.findItemAssignment;
        findCutStatus = repository.findCutStatus;
        findLaserCutStatus = repository.findLaserCutStatus;
        assignItem = repository.assignItem;
        findOrderItemState = repository.findOrderItemState;
    },
}));
vi.mock('../sockets/orderItemSockets.js', () => ({ broadcastOrderItemUpdated: events.item }));
vi.mock('../sockets/cuttingPalletSockets.js', () => ({ broadcastCuttingPalletChanged: events.pallet }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new CuttingPalletsService();
function makeItemContext(overrides: Partial<CuttingPalletOrderItemContext> = {}): CuttingPalletOrderItemContext {
    return {
        id: 2, updatedAt: testDate, laserId: 4, laser: { type: 'LASER', active: true },
        cutAt: null, workflowStatus: { code: 'WAITING' }, ...overrides,
    };
}
function makeAssignment() {
    return {
        id: 3, cuttingPalletId: 11, orderItemId: 2, previousStatus: 'WAITING', appliedStatus: 'CUT',
        sortOrder: 0, createdAt: testDate, updatedAt: testDate, orderItem: makeItem(),
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findOrderContext.mockResolvedValue(makeOrder());
    repository.findPallet.mockResolvedValue(makeCuttingPallet());
    repository.createPallet.mockResolvedValue(makeCuttingPallet());
    repository.findOrderItem.mockResolvedValue(makeItemContext());
    repository.findItemAssignment.mockResolvedValue(null);
    repository.findCutStatus.mockResolvedValue(makeStatus({ code: 'CUT', isCutStatus: true, isTerminal: false }));
    repository.findLaserCutStatus.mockResolvedValue(makeStatus({ id: 6, scope: 'laser', code: 'LASER_CUT' }));
    repository.assignItem.mockResolvedValue({ affectedPalletIds: [10], statusChanged: true });
    repository.findOrderItemState.mockResolvedValue({ updatedAt: testDate, workflowStatus: makeStatus({ code: 'CUT', isCutStatus: true, isTerminal: false }) });
});
afterEach(() => vi.useRealTimers());

describe('CuttingPalletsService', () => {
    describe.each([
        { name: 'createPallet', run: () => service.createPallet(1, {}, user) },
        { name: 'deletePallet', run: () => service.deletePallet(1, 10, user) },
        { name: 'assignItem', run: () => service.assignItem(1, 2, { cuttingPalletId: 10 }, user) },
    ])('$name — zabezpieczenia', ({ run }) => {
        it.each([
            { order: null, code: 404 },
            { order: makeOrder({ isArchived: true }), code: 409 },
            { order: makeOrder({ workflowStatus: makeStatus({ code: orderStatusCodes.sentToWarehouse }) }), code: 409 },
            { order: makeOrder({ department: { ...makeOrder().department, slug: 'other' } }), code: 403 },
        ])('blokuje niedozwoloną operację ($code)', async ({ order, code }) => {
            repository.findOrderContext.mockResolvedValue(order);

            await expect(run()).rejects.toMatchObject({ statusCode: code });
            expect(repository.createPallet).not.toHaveBeenCalled();
            expect(repository.deletePallet).not.toHaveBeenCalled();
            expect(repository.assignItem).not.toHaveBeenCalled();
            expect(events.pallet).not.toHaveBeenCalled();
            expect(events.item).not.toHaveBeenCalled();
        });
    });

    describe('deletePallet', () => {
        it('nie usuwa palety z przypisanymi pozycjami', async () => {
            repository.findPallet.mockResolvedValue(makeCuttingPallet({ items: [makeAssignment()] }));

            await expect(service.deletePallet(1, 10, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.deletePallet).not.toHaveBeenCalled();
        });

        it('usuwa pustą paletę i powiadamia jej widok', async () => {
            await service.deletePallet(1, 10, user, 'client-1');

            expect(repository.findPallet).toHaveBeenCalledWith(1, 10);
            expect(repository.deletePallet).toHaveBeenCalledExactlyOnceWith(10);
            expect(events.pallet).toHaveBeenCalledWith(expect.any(String), 1, 10, { id: 1, username: 'jan' }, 'client-1');
        });
    });

    describe('assignItem', () => {
        it.each([
            { reason: 'brak pozycji', item: null, code: 404 },
            { reason: 'brak maszyny', item: makeItemContext({ laserId: null, laser: null }), code: 400 },
            { reason: 'nieaktywna maszyna', item: makeItemContext({ laser: { type: 'LASER', active: false } }), code: 400 },
            { reason: 'nieobsługiwany typ maszyny', item: makeItemContext({ laser: { type: 'OTHER', active: true } }), code: 400 },
        ])('blokuje przypisanie: $reason', async ({ item, code }) => {
            repository.findOrderItem.mockResolvedValue(item);

            await expect(service.assignItem(1, 2, { cuttingPalletId: 10 }, user)).rejects.toMatchObject({ statusCode: code });
            expect(repository.assignItem).not.toHaveBeenCalled();
        });

        it('odrzuca nieaktualną wersję pozycji przed przypisaniem', async () => {
            await expect(service.assignItem(1, 2, { cuttingPalletId: 10, expectedUpdatedAt: '2025-12-31T10:00:00.000Z' }, user))
                .rejects.toMatchObject({ statusCode: 409, details: { updatedAt: testDate.toISOString() } });
            expect(repository.assignItem).not.toHaveBeenCalled();
        });

        it('odrzuca paletę nieprzynależącą do zamówienia', async () => {
            repository.findPallet.mockResolvedValue(null);

            await expect(service.assignItem(1, 2, { cuttingPalletId: 99 }, user)).rejects.toMatchObject({ statusCode: 404 });
            expect(repository.findPallet).toHaveBeenCalledWith(1, 99);
            expect(repository.assignItem).not.toHaveBeenCalled();
        });

        it.each(['LASER', 'GUILLOTINE'])('pierwsze przypisanie dla %s ustawia status i datę cięcia', async (type) => {
            repository.findOrderItem.mockResolvedValue(makeItemContext({ laser: { type, active: true } }));

            await expect(service.assignItem(1, 2, { cuttingPalletId: 10 }, user, 'client-1'))
                .resolves.toMatchObject({ id: 2, updatedAt: testDate.toISOString(), status: { code: 'CUT' } });

            expect(repository.assignItem).toHaveBeenCalledWith({
                orderId: 1, itemId: 2, departmentId: 1, cuttingPalletId: 10,
                previousStatus: 'WAITING', appliedStatus: 'CUT', appliedStatusId: 5,
                laserStatusId: type === 'LASER' ? 6 : undefined, cutAt: testDate,
            });
            expect(events.item).toHaveBeenCalledWith(1, 2, { id: 1, username: 'jan' }, { sourceClientId: 'client-1' });
            if (type === 'GUILLOTINE') expect(repository.findLaserCutStatus).not.toHaveBeenCalled();
        });

        it.each(['findCutStatus', 'findLaserCutStatus'] as const)('brak konfiguracji %s blokuje przypisanie', async (method) => {
            repository[method].mockResolvedValue(null);

            await expect(service.assignItem(1, 2, { cuttingPalletId: 10 }, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.assignItem).not.toHaveBeenCalled();
        });

        it('przeniesienie pomiędzy paletami nie nadaje ponownie statusu i powiadamia obie palety', async () => {
            repository.findItemAssignment.mockResolvedValue(makeAssignment());
            repository.assignItem.mockResolvedValue({ affectedPalletIds: [11, 10], statusChanged: false });

            await service.assignItem(1, 2, { cuttingPalletId: 10 }, user);

            expect(repository.findCutStatus).not.toHaveBeenCalled();
            expect(repository.assignItem).toHaveBeenCalledWith(expect.objectContaining({ appliedStatus: null, appliedStatusId: null, cutAt: undefined }));
            expect(events.item).not.toHaveBeenCalled();
            expect(events.pallet.mock.calls.map((call) => call[2])).toEqual([11, 10]);
        });

        it('odpięcie nie wymaga maszyny i nie nadpisuje daty cięcia ani statusu lasera', async () => {
            repository.findOrderItem.mockResolvedValue(makeItemContext({ laserId: null, laser: null, cutAt: testDate }));
            repository.findItemAssignment.mockResolvedValue(makeAssignment());

            await service.assignItem(1, 2, { cuttingPalletId: null }, user);

            expect(repository.findPallet).not.toHaveBeenCalled();
            expect(repository.findCutStatus).not.toHaveBeenCalled();
            expect(repository.assignItem).toHaveBeenCalledWith(expect.objectContaining({
                cuttingPalletId: null, appliedStatusId: null, laserStatusId: undefined, cutAt: undefined,
            }));
        });

        it('nie nadpisuje istniejącej daty cięcia przy pierwszym przypisaniu', async () => {
            repository.findOrderItem.mockResolvedValue(makeItemContext({ cutAt: testDate }));

            await service.assignItem(1, 2, { cuttingPalletId: 10 }, user);

            expect(repository.assignItem).toHaveBeenCalledWith(expect.objectContaining({ cutAt: undefined, laserStatusId: undefined }));
            expect(repository.findLaserCutStatus).not.toHaveBeenCalled();
        });

        it('nie powiadamia widoków po błędzie zapisu przypisania', async () => {
            const error = new Error('Błąd zapisu');
            repository.assignItem.mockRejectedValue(error);

            await expect(service.assignItem(1, 2, { cuttingPalletId: 10 }, user)).rejects.toBe(error);
            expect(events.item).not.toHaveBeenCalled();
            expect(events.pallet).not.toHaveBeenCalled();
        });
    });
});
