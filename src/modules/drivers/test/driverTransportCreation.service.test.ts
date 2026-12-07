import type { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import type { DriverTransportsRepository } from '../repository/driverTransports.repository.js';
import { DriverTransportCreationService } from '../services/driverTransportCreation.service.js';
import { makeCargoPallet, makeCreationData, makeTransport, makeTransportItem, manager, user } from './drivers.fixtures.js';

const cargo = vi.hoisted(() => ({
    findAvailableCargo: vi.fn<DriverTransportCargoRepository['findAvailableCargo']>(),
    restoreCargo: vi.fn<DriverTransportCargoRepository['restoreCargo']>(),
}));
const repository = vi.hoisted(() => ({
    findStatus: vi.fn<DriverTransportsRepository['findStatus']>(),
    createTransport: vi.fn<DriverTransportsRepository['createTransport']>(),
}));
vi.mock('../repository/driverTransportCargo.repository.js', () => ({ DriverTransportCargoRepository: class {
    findAvailableCargo = cargo.findAvailableCargo; restoreCargo = cargo.restoreCargo;
} }));
vi.mock('../repository/driverTransports.repository.js', () => ({ DriverTransportsRepository: class {
    findStatus = repository.findStatus; createTransport = repository.createTransport;
} }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new DriverTransportCreationService();
const transaction = {} as Prisma.TransactionClient;
const ids = { palletIds: [10], orderItemIds: [], shortageIds: [] };
beforeEach(() => {
    vi.resetAllMocks();
    cargo.findAvailableCargo.mockResolvedValue({ pallets: [makeCargoPallet()], orderItems: [], shortages: [] });
    repository.findStatus.mockResolvedValue({ id: 5 });
    repository.createTransport.mockResolvedValue(makeTransport());
});

describe('DriverTransportCreationService', () => {
    describe('createTransport', () => {
        it.each([
            { type: 'container' as const, selected: { palletIds: [], orderItemIds: [], shortageIds: [] } },
            { type: 'container' as const, selected: { palletIds: [10, 10], orderItemIds: [], shortageIds: [] } },
            { type: 'container' as const, selected: { palletIds: [10], orderItemIds: [2], shortageIds: [] } },
            { type: 'cut_parts' as const, selected: { palletIds: [10], orderItemIds: [], shortageIds: [] } },
            { type: 'finished_shortages' as const, selected: { palletIds: [], orderItemIds: [2], shortageIds: [] } },
            { type: 'custom' as const, selected: ids },
        ])('odrzuca nieprawidłowy skład typu $type przed zapisem', async ({ type, selected }) => {
            await expect(service.createTransport(transaction, makeCreationData({ type, notes: 'Opis' }), selected)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createTransport).not.toHaveBeenCalled();
        });

        it.each([{ source: 'automatic' as const, notes: 'Opis' }, { source: 'manual' as const, notes: ' ' }])('custom wymaga ręcznego źródła i opisu', async (patch) => {
            await expect(service.createTransport(transaction, makeCreationData({ type: 'custom', ...patch }), { palletIds: [], orderItemIds: [], shortageIds: [] })).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.createTransport).not.toHaveBeenCalled();
        });

        it('custom z opisem nie pobiera ładunku systemowego', async () => {
            await service.createTransport(transaction, makeCreationData({ type: 'custom', notes: 'Ręczny ładunek', weightKg: 12 }), { palletIds: [], orderItemIds: [], shortageIds: [] });
            expect(cargo.findAvailableCargo).not.toHaveBeenCalled();
            expect(repository.createTransport).toHaveBeenCalledWith(transaction, expect.objectContaining({ weightKg: 12, pallets: { create: [] } }));
        });

        it('oblicza wagę palety z produktów, konstrukcji i dodatków', async () => {
            cargo.findAvailableCargo.mockResolvedValue({ pallets: [makeCargoPallet({ manualWeightKg: null, extraWeight: 3, items: [{ quantity: 2, product: { weightKg: 4 } }] })], orderItems: [], shortages: [] });
            await service.createTransport(transaction, makeCreationData(), ids, user);
            expect(repository.createTransport).toHaveBeenCalledWith(transaction, expect.objectContaining({ weightKg: 36, pallets: { create: [{ palletId: 10, weightKg: 36 }] } }));
        });

        it('odrzuca ładunek zajęty lub niedostępny', async () => {
            cargo.findAvailableCargo.mockResolvedValue({ pallets: [], orderItems: [], shortages: [] });
            await expect(service.createTransport(transaction, makeCreationData(), ids)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createTransport).not.toHaveBeenCalled();
        });

        it('odrzuca ładunek obcego działu, ale drivers.manage znosi ograniczenie', async () => {
            cargo.findAvailableCargo.mockResolvedValue({ pallets: [makeCargoPallet({ ownerDepartment: { slug: 'other' } })], orderItems: [], shortages: [] });
            await expect(service.createTransport(transaction, makeCreationData(), ids, user)).rejects.toMatchObject({ statusCode: 403 });
            expect(repository.createTransport).not.toHaveBeenCalled();
            await service.createTransport(transaction, makeCreationData(), ids, manager);
            expect(repository.createTransport).toHaveBeenCalledOnce();
        });

        it.each([-1, Number.NaN])('odrzuca nieprawidłową wagę %s', async (manualWeightKg) => {
            cargo.findAvailableCargo.mockResolvedValue({ pallets: [makeCargoPallet({ manualWeightKg })], orderItems: [], shortages: [] });
            await expect(service.createTransport(transaction, makeCreationData(), ids)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createTransport).not.toHaveBeenCalled();
        });

        it.each([
            { expected: [] }, { expected: [{ kind: 'pallet' as const, id: 10, quantity: 2 }] },
            { expected: [{ kind: 'pallet' as const, id: 11, quantity: 1 }] },
        ])('odrzuca nieaktualne podsumowanie ilości lub składu', async ({ expected }) => {
            await expect(service.createTransport(transaction, makeCreationData(), ids, user, expected)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createTransport).not.toHaveBeenCalled();
        });

        it('akceptuje zgodne podsumowanie palet', async () => {
            await service.createTransport(transaction, makeCreationData(), ids, user, [{ kind: 'pallet', id: 10, quantity: 1 }]);
            expect(repository.createTransport).toHaveBeenCalledOnce();
        });

        it('brak początkowego statusu blokuje zapis', async () => {
            repository.findStatus.mockResolvedValue(null);
            await expect(service.createTransport(transaction, makeCreationData(), ids)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.createTransport).not.toHaveBeenCalled();
        });
    });

    describe('przywracanie i sprawdzanie rezerwacji', () => {
        it('przed przywróceniem sprawdza aktualne ilości i nie odtwarza nieaktualnego ładunku', async () => {
            cargo.findAvailableCargo.mockResolvedValue({ pallets: [], orderItems: [{ id: 2, quantity: 6, order: { department: { slug: 'production' } } }], shortages: [] });
            const transport = makeTransport({ type: 'cut_parts', pallets: [], orderItems: [makeTransportItem(5)] });
            await expect(service.restoreTransportCargo(transaction, transport)).rejects.toMatchObject({ statusCode: 409 });
            expect(cargo.restoreCargo).not.toHaveBeenCalled();
        });

        it('po potwierdzeniu dostępności przywraca rezerwację', async () => {
            await service.restoreTransportCargo(transaction, makeTransport());
            expect(cargo.restoreCargo).toHaveBeenCalledExactlyOnceWith(transaction, 30);
        });

        it('sprawdzenie przed odbiorem pomija własną rezerwację transportu', async () => {
            await service.ensureTransportCargoAvailable(transaction, makeTransport(), true);
            expect(cargo.findAvailableCargo).toHaveBeenCalledWith(transaction, expect.objectContaining(ids), 30);
        });
    });
});
