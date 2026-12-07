import type { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import type { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import type { DriverTransportCreationService } from '../services/driverTransportCreation.service.js';
import { DriverAutomationService } from '../services/driverAutomation.service.js';
import { makePendingPallet, makeTransport, makeTrigger } from './drivers.fixtures.js';

const dependencies = vi.hoisted(() => ({
    triggers: vi.fn<DriverTriggersRepository['findActiveConfirmationTriggers']>(),
    pallets: vi.fn<DriverTransportCargoRepository['findPendingPallets']>(),
    create: vi.fn<DriverTransportCreationService['createTransport']>(),
}));
vi.mock('../repository/driverTriggers.repository.js', () => ({ DriverTriggersRepository: class { findActiveConfirmationTriggers = dependencies.triggers; } }));
vi.mock('../repository/driverTransportCargo.repository.js', () => ({ DriverTransportCargoRepository: class { findPendingPallets = dependencies.pallets; } }));
vi.mock('../services/driverTransportCreation.service.js', () => ({ DriverTransportCreationService: class { createTransport = dependencies.create; } }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new DriverAutomationService();
const transaction = {} as Prisma.TransactionClient;
beforeEach(() => {
    vi.resetAllMocks();
    dependencies.triggers.mockResolvedValue([makeTrigger()]);
    dependencies.pallets.mockResolvedValue([makePendingPallet(), makePendingPallet({ id: 11 }), makePendingPallet({ id: 12 })]);
    dependencies.create.mockResolvedValue(makeTransport());
});

describe('DriverAutomationService.createTransports', () => {
    it('bez reguł nie odczytuje ładunku i nie tworzy transportów', async () => {
        dependencies.triggers.mockResolvedValue([]);
        await expect(service.createTransports(transaction, { departmentId: 1, createdById: 1 })).resolves.toEqual([]);
        expect(dependencies.pallets).not.toHaveBeenCalled();
    });

    it('tworzy pełną grupę według limitu liczby palet i pozostawia niepełną', async () => {
        await service.createTransports(transaction, { departmentId: 1, createdById: 1 });
        expect(dependencies.create).toHaveBeenCalledExactlyOnceWith(transaction, expect.objectContaining({ type: 'container', source: 'automatic', triggerId: 1 }), { palletIds: [10, 11], orderItemIds: [], shortageIds: [] });
    });

    it('flush zamówienia dołącza jego niepełną końcową grupę', async () => {
        await service.createTransports(transaction, { departmentId: 1, createdById: 1, flushOrderId: 20 });
        expect(dependencies.create).toHaveBeenCalledTimes(2);
        expect(dependencies.create).toHaveBeenLastCalledWith(transaction, expect.any(Object), { palletIds: [12], orderItemIds: [], shortageIds: [] });
    });

    it('flush innego zamówienia nie wysyła niepełnej grupy', async () => {
        dependencies.pallets.mockResolvedValue([makePendingPallet()]);
        await expect(service.createTransports(transaction, { departmentId: 1, createdById: 1, flushOrderId: 99 })).resolves.toEqual([]);
        expect(dependencies.create).not.toHaveBeenCalled();
    });

    it('rozdziela grupę przed przekroczeniem limitu wagi', async () => {
        dependencies.triggers.mockResolvedValue([makeTrigger({ maxPallets: null, maxWeightKg: 10 })]);
        dependencies.pallets.mockResolvedValue([makePendingPallet({ manualWeightKg: 6 }), makePendingPallet({ id: 11, manualWeightKg: 6 })]);
        await service.createTransports(transaction, { departmentId: 1, createdById: 1, flushOrderId: 20 });
        expect(dependencies.create.mock.calls.map((call) => call[2].palletIds)).toEqual([[10], [11]]);
    });

    it('tolerancja zmiennoprzecinkowa zachowuje jeden transport dla 0.1 + 0.2 przy limicie 0.3', async () => {
        dependencies.triggers.mockResolvedValue([makeTrigger({ maxPallets: null, maxWeightKg: 0.3 })]);
        dependencies.pallets.mockResolvedValue([makePendingPallet({ manualWeightKg: 0.1 }), makePendingPallet({ id: 11, manualWeightKg: 0.2 })]);
        await service.createTransports(transaction, { departmentId: 1, createdById: 1 });
        expect(dependencies.create).toHaveBeenCalledExactlyOnceWith(transaction, expect.any(Object), { palletIds: [10, 11], orderItemIds: [], shortageIds: [] });
    });

    it('paleta trafia tylko do pierwszej pasującej reguły', async () => {
        dependencies.triggers.mockResolvedValue([makeTrigger({ id: 1, maxPallets: 2 }), makeTrigger({ id: 2, maxPallets: 1 })]);
        dependencies.pallets.mockResolvedValue([makePendingPallet()]);
        await service.createTransports(transaction, { departmentId: 1, createdById: 1 });
        expect(dependencies.create).not.toHaveBeenCalled();
    });

    it('reguła kontrahenta wymaga zgodności wszystkich zamówień na palecie', async () => {
        dependencies.triggers.mockResolvedValue([makeTrigger({ contractorId: 1, contractor: { id: 1, name: 'Firma' }, maxPallets: 1 })]);
        dependencies.pallets.mockResolvedValue([makePendingPallet({ assignments: [{ order: { id: 20, contractorId: 1, company: null } }, { order: { id: 21, contractorId: 2, company: null } }] })]);
        await service.createTransports(transaction, { departmentId: 1, createdById: 1 });
        expect(dependencies.create).not.toHaveBeenCalled();
    });

    it('nieprawidłowa waga blokuje tworzenie transportu', async () => {
        dependencies.pallets.mockResolvedValue([makePendingPallet({ manualWeightKg: -1 })]);
        await expect(service.createTransports(transaction, { departmentId: 1, createdById: 1 })).rejects.toMatchObject({ statusCode: 409 });
        expect(dependencies.create).not.toHaveBeenCalled();
    });
});
