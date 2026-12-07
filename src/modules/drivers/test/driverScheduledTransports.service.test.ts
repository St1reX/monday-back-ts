import type { Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import type { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import type { DriverTransportCreationService } from '../services/driverTransportCreation.service.js';
import { DriverScheduledTransportsService } from '../services/driverScheduledTransports.service.js';
import { makePendingPallet, makeScheduledTrigger, makeTransport, startedAt, testDate, type ScheduledTrigger } from './drivers.fixtures.js';

const repository = vi.hoisted(() => ({
    findScheduledTriggers: vi.fn<DriverTriggersRepository['findScheduledTriggers']>(),
    withScheduledTriggerTransaction: vi.fn<DriverTriggersRepository['withScheduledTriggerTransaction']>(),
    markScheduledSlot: vi.fn<DriverTriggersRepository['markScheduledSlot']>(),
}));
const cargo = vi.hoisted(() => ({
    pallets: vi.fn<DriverTransportCargoRepository['findPendingPallets']>(),
    parts: vi.fn<DriverTransportCargoRepository['findAvailableScheduledParts']>(),
}));
const effects = vi.hoisted(() => ({ create: vi.fn<DriverTransportCreationService['createTransport']>(), transport: vi.fn(), trigger: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock('../repository/driverTriggers.repository.js', () => ({ DriverTriggersRepository: class {
    findScheduledTriggers = repository.findScheduledTriggers;
    withScheduledTriggerTransaction = repository.withScheduledTriggerTransaction;
    markScheduledSlot = repository.markScheduledSlot;
} }));
vi.mock('../repository/driverTransportCargo.repository.js', () => ({ DriverTransportCargoRepository: class { findPendingPallets = cargo.pallets; findAvailableScheduledParts = cargo.parts; } }));
vi.mock('../services/driverTransportCreation.service.js', () => ({ DriverTransportCreationService: class { createTransport = effects.create; } }));
vi.mock('../sockets/driversSockets.js', () => ({ broadcastDriverTransportChange: effects.transport, broadcastDriverTriggersChanged: effects.trigger }));
vi.mock('../../../config/logger/appLogger.js', () => ({ appLogger: { info: effects.info, error: effects.error } }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new DriverScheduledTransportsService();
const transaction = {} as Prisma.TransactionClient;
beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findScheduledTriggers.mockResolvedValue([makeScheduledTrigger()]);
    repository.withScheduledTriggerTransaction.mockImplementation(async <T>(id: number, operation: (tx: Prisma.TransactionClient, trigger: ScheduledTrigger) => Promise<T>) => operation(transaction, makeScheduledTrigger({ id })));
    cargo.pallets.mockResolvedValue([makePendingPallet()]);
    cargo.parts.mockResolvedValue({ palletIds: [], orderItemIds: [2], shortageIds: [] });
    effects.create.mockResolvedValue(makeTransport());
});
afterEach(() => vi.useRealTimers());

describe('DriverScheduledTransportsService.run', () => {
    it('tworzy transport w bieżącym terminie warszawskim i zapisuje obsłużoną minutę', async () => {
        await service.run(startedAt);
        expect(effects.create).toHaveBeenCalledWith(transaction, expect.objectContaining({ source: 'automatic', triggerId: 1, createdById: null }), { palletIds: [10], orderItemIds: [], shortageIds: [] });
        expect(repository.markScheduledSlot).toHaveBeenCalledWith(transaction, 1, '2026-12-07T10:00', 1);
        expect(effects.transport).toHaveBeenCalledOnce();
        expect(effects.trigger).toHaveBeenCalledOnce();
    });

    it.each([
        { scheduleTimes: ['09:00'] }, { scheduleDays: [2] }, { lastScheduledSlot: '2026-12-07T10:00' },
        { scheduleChangedAt: testDate },
    ])('pomija termin niekwalifikujący się do uruchomienia', async (patch) => {
        repository.findScheduledTriggers.mockResolvedValue([makeScheduledTrigger(patch)]);
        await service.run(startedAt);
        expect(repository.withScheduledTriggerTransaction).not.toHaveBeenCalled();
    });

    it('nie nadrabia terminu z minuty uruchomienia procesu', async () => {
        await service.run(testDate);
        expect(repository.withScheduledTriggerTransaction).not.toHaveBeenCalled();
    });

    it('ponowne sprawdzenie w transakcji chroni już obsłużony termin', async () => {
        repository.withScheduledTriggerTransaction.mockImplementation(async <T>(_id: number, operation: (tx: Prisma.TransactionClient, trigger: ScheduledTrigger) => Promise<T>) => operation(transaction, makeScheduledTrigger({ lastScheduledSlot: '2026-12-07T10:00' })));
        await service.run(startedAt);
        expect(effects.create).not.toHaveBeenCalled();
        expect(repository.markScheduledSlot).not.toHaveBeenCalled();
        expect(effects.trigger).not.toHaveBeenCalled();
    });

    it('brak ładunku także zapisuje termin, bez transportu i jego socketu', async () => {
        cargo.pallets.mockResolvedValue([]);
        await service.run(startedAt);
        expect(repository.markScheduledSlot).toHaveBeenCalledWith(transaction, 1, '2026-12-07T10:00', 0);
        expect(effects.create).not.toHaveBeenCalled();
        expect(effects.transport).not.toHaveBeenCalled();
    });

    it('dla formatek pobiera gotowe części zamiast palet', async () => {
        const trigger = makeScheduledTrigger({ type: 'cut_parts', laserId: 4, laser: { type: 'LASER', active: true, productionSiteId: 1 } });
        repository.findScheduledTriggers.mockResolvedValue([trigger]);
        repository.withScheduledTriggerTransaction.mockImplementation(async <T>(_id: number, operation: (tx: Prisma.TransactionClient, candidate: ScheduledTrigger) => Promise<T>) => operation(transaction, trigger));
        await service.run(startedAt);
        expect(cargo.parts).toHaveBeenCalledWith(transaction, trigger);
        expect(cargo.pallets).not.toHaveBeenCalled();
        expect(effects.create).toHaveBeenCalledWith(transaction, expect.objectContaining({ type: 'cut_parts' }), { palletIds: [], orderItemIds: [2], shortageIds: [] });
    });

    it('błąd pojedynczej reguły jest logowany, a kolejne reguły są nadal przetwarzane', async () => {
        repository.findScheduledTriggers.mockResolvedValue([makeScheduledTrigger(), makeScheduledTrigger({ id: 2 })]);
        repository.withScheduledTriggerTransaction.mockRejectedValueOnce(new Error('Błąd reguły'));
        await service.run(startedAt);
        expect(effects.error).toHaveBeenCalledOnce();
        expect(repository.markScheduledSlot).toHaveBeenCalledWith(transaction, 2, '2026-12-07T10:00', 1);
    });

    it('nie wysyła socketów po błędzie zapisu terminu w transakcji', async () => {
        repository.markScheduledSlot.mockRejectedValue(new Error('Błąd zapisu terminu'));
        await service.run(startedAt);
        expect(effects.transport).not.toHaveBeenCalled();
        expect(effects.trigger).not.toHaveBeenCalled();
        expect(effects.error).toHaveBeenCalledOnce();
    });
});
