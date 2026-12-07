import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import { DriverTriggersService } from '../services/driverTriggers.service.js';
import { makeTrigger, makeTriggerInput, testDate } from './drivers.fixtures.js';

const repository = vi.hoisted(() => ({
    findTriggerById: vi.fn<DriverTriggersRepository['findTriggerById']>(),
    findTriggerReferences: vi.fn<DriverTriggersRepository['findTriggerReferences']>(),
    createTrigger: vi.fn<DriverTriggersRepository['createTrigger']>(),
    updateTrigger: vi.fn<DriverTriggersRepository['updateTrigger']>(),
    deactivateTrigger: vi.fn<DriverTriggersRepository['deactivateTrigger']>(),
}));
const broadcast = vi.hoisted(() => vi.fn());
vi.mock('../repository/driverTriggers.repository.js', () => ({ DriverTriggersRepository: class {
    findTriggerById = repository.findTriggerById;
    findTriggerReferences = repository.findTriggerReferences;
    createTrigger = repository.createTrigger;
    updateTrigger = repository.updateTrigger;
    deactivateTrigger = repository.deactivateTrigger;
} }));
vi.mock('../sockets/driversSockets.js', () => ({ broadcastDriverTriggersChanged: broadcast }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new DriverTriggersService();
beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findTriggerById.mockResolvedValue(makeTrigger());
    repository.findTriggerReferences.mockResolvedValue({ department: { id: 1, active: 1 }, contractor: null, warehouses: [{ id: 2, active: 1 }], productionSites: [{ id: 1 }], laser: null });
    repository.createTrigger.mockResolvedValue(makeTrigger());
    repository.updateTrigger.mockResolvedValue(makeTrigger());
});
afterEach(() => vi.useRealTimers());

describe('DriverTriggersService', () => {
    describe('addTrigger', () => {
        it.each([
            { reason: 'typ custom', patch: { type: 'custom' as const } },
            { reason: 'formatki bez harmonogramu', patch: { type: 'cut_parts' as const } },
            { reason: 'brak limitów', patch: { maxPallets: null, maxWeightKg: null } },
            { reason: 'brak dni', patch: { isCronTrigger: true, scheduleDays: [] } },
            { reason: 'brak godzin', patch: { isCronTrigger: true, scheduleTimes: [] } },
            { reason: 'brak działu', patch: { departmentId: null } },
            { reason: 'oba punkty odbioru', patch: { pickupWarehouseId: 1 } },
            { reason: 'ta sama trasa', patch: { deliveryWarehouseId: null, deliveryProductionSiteId: 1 } },
        ])('odrzuca niepoprawną regułę: $reason', async ({ patch }) => {
            await expect(service.addTrigger(makeTriggerInput(patch))).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createTrigger).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });

        it('aktywna reguła wymaga aktywnych powiązań', async () => {
            repository.findTriggerReferences.mockResolvedValue({ department: { id: 1, active: 0 }, contractor: null, warehouses: [{ id: 2, active: 1 }], productionSites: [{ id: 1 }], laser: null });
            await expect(service.addTrigger(makeTriggerInput())).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createTrigger).not.toHaveBeenCalled();
        });

        it('formatki wymagają lasera w miejscu odbioru', async () => {
            await expect(service.addTrigger(makeTriggerInput({ type: 'cut_parts', isCronTrigger: true, laserId: 4 }))).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createTrigger).not.toHaveBeenCalled();
        });

        it('zapisuje poprawną regułę przed wysłaniem socketu', async () => {
            const input = makeTriggerInput();
            await service.addTrigger(input);
            expect(repository.createTrigger).toHaveBeenCalledExactlyOnceWith(input);
            expect(repository.createTrigger.mock.invocationCallOrder[0]).toBeLessThan(broadcast.mock.invocationCallOrder[0]!);
        });
    });

    describe('patchTrigger', () => {
        it('zmiana nazwy i priorytetu nie resetuje ostatniego terminu', async () => {
            await service.patchTrigger(1, { name: 'Nowa nazwa', priority: 2 });
            expect(repository.updateTrigger).toHaveBeenCalledWith(1, { name: 'Nowa nazwa', priority: 2 });
        });

        it('zmiana harmonogramu resetuje termin i zapisuje czas zmiany konfiguracji', async () => {
            await service.patchTrigger(1, { scheduleTimes: ['11:00'] });
            expect(repository.updateTrigger).toHaveBeenCalledWith(1, { scheduleTimes: ['11:00'], scheduleChangedAt: testDate, lastScheduledSlot: null });
        });

        it('pozostawienie tej samej konfiguracji nie resetuje terminu', async () => {
            await service.patchTrigger(1, { scheduleTimes: ['10:00'] });
            expect(repository.updateTrigger).toHaveBeenCalledWith(1, { scheduleTimes: ['10:00'] });
        });

        it('waliduje stan docelowy po połączeniu obecnych danych z patchem', async () => {
            await expect(service.patchTrigger(1, { maxPallets: null })).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.updateTrigger).not.toHaveBeenCalled();
        });

        it('brak reguły lub błąd zapisu nie wysyła socketu', async () => {
            repository.findTriggerById.mockResolvedValueOnce(null);
            await expect(service.patchTrigger(1, { name: 'Nowa' })).rejects.toMatchObject({ statusCode: 404 });
            const error = new Error('Błąd zapisu');
            repository.updateTrigger.mockRejectedValue(error);
            await expect(service.patchTrigger(1, { name: 'Nowa' })).rejects.toBe(error);
            expect(broadcast).not.toHaveBeenCalled();
        });
    });
});
