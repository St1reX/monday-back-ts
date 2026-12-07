import type { Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTransportsRepository } from '../repository/driverTransports.repository.js';
import type { DriverTransportCargoRepository } from '../repository/driverTransportCargo.repository.js';
import type { DriverTransportCreationService } from '../services/driverTransportCreation.service.js';
import { DriverTransportsService } from '../services/driverTransports.service.js';
import { makeManualInput, makeStatus, makeTransport, manager, testDate, user } from './drivers.fixtures.js';

const repository = vi.hoisted(() => ({
    findTransportById: vi.fn<DriverTransportsRepository['findTransportById']>(),
    withTransportTransaction: vi.fn<DriverTransportsRepository['withTransportTransaction']>(),
    withCreationTransaction: vi.fn<DriverTransportsRepository['withCreationTransaction']>(),
    findStatus: vi.fn<DriverTransportsRepository['findStatus']>(),
    findDriver: vi.fn<DriverTransportsRepository['findDriver']>(),
    findManualTransportReferences: vi.fn<DriverTransportsRepository['findManualTransportReferences']>(),
    updateTransport: vi.fn<DriverTransportsRepository['updateTransport']>(),
    updateTransportPallets: vi.fn<DriverTransportsRepository['updateTransportPallets']>(),
}));
const cargo = vi.hoisted(() => ({
    release: vi.fn<DriverTransportCargoRepository['releaseCargo']>(),
    departments: vi.fn<DriverTransportCargoRepository['findSelectableDepartments']>(),
}));
const creation = vi.hoisted(() => ({
    create: vi.fn<DriverTransportCreationService['createTransport']>(),
    check: vi.fn<DriverTransportCreationService['ensureTransportCargoAvailable']>(),
    restore: vi.fn<DriverTransportCreationService['restoreTransportCargo']>(),
}));
const broadcast = vi.hoisted(() => vi.fn());
vi.mock('../repository/driverTransports.repository.js', () => ({ DriverTransportsRepository: class {
    findTransportById = repository.findTransportById;
    withTransportTransaction = repository.withTransportTransaction;
    withCreationTransaction = repository.withCreationTransaction;
    findStatus = repository.findStatus;
    findDriver = repository.findDriver;
    findManualTransportReferences = repository.findManualTransportReferences;
    updateTransport = repository.updateTransport;
    updateTransportPallets = repository.updateTransportPallets;
} }));
vi.mock('../repository/driverTransportCargo.repository.js', () => ({ DriverTransportCargoRepository: class { releaseCargo = cargo.release; findSelectableDepartments = cargo.departments; } }));
vi.mock('../services/driverTransportCreation.service.js', () => ({ DriverTransportCreationService: class {
    createTransport = creation.create; ensureTransportCargoAvailable = creation.check; restoreTransportCargo = creation.restore;
} }));
vi.mock('../sockets/driversSockets.js', () => ({ broadcastDriverTransportChange: broadcast }));
vi.mock('../../../config/env.js', () => ({ isDevelopment: false }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

const service = new DriverTransportsService();
// Testujemy sekwencję operacji serwisu, bez rzeczywistych transakcji i blokad bazy.
const transaction = {} as Prisma.TransactionClient;
beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(testDate);
    repository.findTransportById.mockResolvedValue(makeTransport());
    repository.withTransportTransaction.mockImplementation(async <T>(_id: number, operation: (tx: Prisma.TransactionClient) => Promise<T>) => operation(transaction));
    repository.withCreationTransaction.mockImplementation(async <T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) => operation(transaction));
    repository.findStatus.mockResolvedValue({ id: 5 });
    repository.findDriver.mockResolvedValue({ id: 1 });
    repository.findManualTransportReferences.mockResolvedValue({ department: { id: 1, slug: 'production', active: 1 }, warehouses: [{ id: 2, active: 1 }], productionSites: [{ id: 1 }] });
    repository.updateTransport.mockResolvedValue(makeTransport());
    repository.updateTransportPallets.mockResolvedValue(1);
    creation.create.mockResolvedValue(makeTransport());
    cargo.departments.mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe('DriverTransportsService', () => {
    it('widoczność działów ogranicza do użytkownika, a drivers.manage znosi filtr', async () => {
        await service.getCargoDepartments(user);
        expect(cargo.departments).toHaveBeenLastCalledWith([1]);
        await service.getCargoDepartments(manager);
        expect(cargo.departments).toHaveBeenLastCalledWith(undefined);
    });

    describe('addManualTransport', () => {
        it('przekazuje ładunek i podsumowanie do tworzenia w transakcji', async () => {
            const expectedCargo = [{ kind: 'pallet' as const, id: 10, quantity: 1 }];
            await service.addManualTransport(makeManualInput({ expectedCargo }), user);
            expect(creation.create).toHaveBeenCalledWith(transaction, expect.objectContaining({ source: 'manual', triggerId: null, createdById: 1 }), { palletIds: [10], orderItemIds: [], shortageIds: [] }, user, expectedCargo);
            expect(broadcast).toHaveBeenCalledOnce();
        });

        it('odrzuca trasę z takim samym odbiorem i dostawą', async () => {
            await expect(service.addManualTransport(makeManualInput({ deliveryWarehouseId: null, deliveryProductionSiteId: 1 }), user)).rejects.toMatchObject({ statusCode: 422 });
            expect(repository.withCreationTransaction).not.toHaveBeenCalled();
        });

        it('odrzuca dział bez dostępu przed tworzeniem transportu', async () => {
            repository.findManualTransportReferences.mockResolvedValue({ department: { id: 2, slug: 'other', active: 1 }, warehouses: [{ id: 2, active: 1 }], productionSites: [{ id: 1 }] });
            await expect(service.addManualTransport(makeManualInput(), user)).rejects.toMatchObject({ statusCode: 403 });
            expect(creation.create).not.toHaveBeenCalled();
        });

        it('nie rozsyła utworzenia po błędzie rezerwacji ładunku', async () => {
            const error = new Error('Zajęty ładunek');
            creation.create.mockRejectedValue(error);
            await expect(service.addManualTransport(makeManualInput(), user)).rejects.toBe(error);
            expect(broadcast).not.toHaveBeenCalled();
        });
    });

    describe('acceptTransport', () => {
        it('przypisuje oczekujący transport kierowcy', async () => {
            await service.acceptTransport(30, user);
            expect(repository.findTransportById).toHaveBeenCalledWith(30, transaction);
            expect(repository.updateTransport).toHaveBeenCalledWith(transaction, 30, { statusId: 5, driverId: 1, acceptedAt: testDate });
            expect(broadcast).toHaveBeenCalledOnce();
        });

        it('ponowne przyjęcie przez tego samego kierowcę pomija zapis i socket', async () => {
            repository.findTransportById.mockResolvedValue(makeTransport({ driverId: 1, acceptedAt: testDate }));
            await service.acceptTransport(30, user);
            expect(repository.updateTransport).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });

        it.each([
            makeTransport({ driverId: 2 }), makeTransport({ workflowStatus: makeStatus({ code: 'cancelled' }) }),
        ])('odrzuca transport zajęty lub nieoczekujący', async (transport) => {
            repository.findTransportById.mockResolvedValue(transport);
            await expect(service.acceptTransport(30, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateTransport).not.toHaveBeenCalled();
        });

        it('rola administracyjna nie zastępuje roli kierowcy', async () => {
            await expect(service.acceptTransport(30, manager)).rejects.toMatchObject({ statusCode: 403 });
            expect(repository.withTransportTransaction).not.toHaveBeenCalled();
        });
    });

    describe.each([
        { method: 'pickupTransport', code: 'accepted', pickedUpAt: null },
        { method: 'deliverTransport', code: 'picked_up', pickedUpAt: testDate },
    ] as const)('$method', ({ method, code, pickedUpAt }) => {
        const current = () => makeTransport({ driverId: 1, acceptedAt: testDate, pickedUpAt, workflowStatus: makeStatus({ code }) });
        beforeEach(() => repository.findTransportById.mockResolvedValue(current()));

        it('aktualizuje wszystkie palety przed transportem i dopiero potem wysyła socket', async () => {
            await service[method](30, user);
            expect(repository.updateTransportPallets).toHaveBeenCalledWith(transaction, 30, 5, expect.objectContaining({ statusId: 5 }));
            expect(repository.updateTransportPallets.mock.invocationCallOrder[0]).toBeLessThan(repository.updateTransport.mock.invocationCallOrder[0]!);
            expect(repository.updateTransport.mock.invocationCallOrder[0]).toBeLessThan(broadcast.mock.invocationCallOrder[0]!);
        });

        it('odrzuca innego kierowcę', async () => {
            await expect(service[method](30, { ...user, id: 2 })).rejects.toMatchObject({ statusCode: 403 });
            expect(repository.updateTransport).not.toHaveBeenCalled();
        });

        it('powtórzenie potwierdzenia nie zapisuje i nie wysyła socketu', async () => {
            repository.findTransportById.mockResolvedValue({ ...current(), ...(method === 'pickupTransport' ? { pickedUpAt: testDate } : { deliveredAt: testDate }) });
            await service[method](30, user);
            expect(repository.updateTransport).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });

        it('nie potwierdza transportu, gdy choć jedna paleta ma niewłaściwy status', async () => {
            repository.updateTransportPallets.mockResolvedValue(0);
            await expect(service[method](30, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateTransport).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });

        it('zwolniona rezerwacja blokuje potwierdzenie', async () => {
            const transport = current();
            repository.findTransportById.mockResolvedValue({ ...transport, pallets: transport.pallets.map((pallet) => ({ ...pallet, releasedAt: testDate })) });
            await expect(service[method](30, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateTransportPallets).not.toHaveBeenCalled();
        });
    });

    it('przed odbiorem sprawdza aktualny ładunek z pominięciem własnej rezerwacji', async () => {
        const transport = makeTransport({ driverId: 1, acceptedAt: testDate, workflowStatus: makeStatus({ code: 'accepted' }) });
        repository.findTransportById.mockResolvedValue(transport);
        await service.pickupTransport(30, user);
        expect(creation.check).toHaveBeenCalledExactlyOnceWith(transaction, transport, true);
    });

    describe('cancelTransport', () => {
        it('anulowanie ręcznego transportu zwalnia rezerwacje', async () => {
            await service.cancelTransport(30, user);
            expect(cargo.release).toHaveBeenCalledExactlyOnceWith(transaction, 30);
            expect(repository.updateTransport).toHaveBeenCalledWith(transaction, 30, { statusId: 5 });
        });

        it.each([
            makeTransport({ source: 'automatic' }), makeTransport({ pickedUpAt: testDate }),
            makeTransport({ workflowStatus: makeStatus({ code: 'delivered' }) }),
        ])('odrzuca automatyczny lub już odebrany transport', async (transport) => {
            repository.findTransportById.mockResolvedValue(transport);
            await expect(service.cancelTransport(30, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(cargo.release).not.toHaveBeenCalled();
            expect(repository.updateTransport).not.toHaveBeenCalled();
        });
    });

    describe('patchTransportStatus', () => {
        it('ten sam status i kierowca nie powodują zapisu', async () => {
            await service.patchTransportStatus(30, { status: 'pending', driverId: null }, manager);
            expect(repository.updateTransport).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });

        it('nie pozwala przypisać użytkownika bez roli kierowcy', async () => {
            repository.findDriver.mockResolvedValue(null);
            await expect(service.patchTransportStatus(30, { status: 'accepted', driverId: 99 }, manager)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.updateTransport).not.toHaveBeenCalled();
        });

        it('wznowienie anulowanego transportu przywraca rezerwacje przed zmianą statusu', async () => {
            repository.findTransportById.mockResolvedValue(makeTransport({ workflowStatus: makeStatus({ code: 'cancelled' }) }));
            await service.patchTransportStatus(30, { status: 'pending', driverId: null }, manager);
            expect(creation.restore).toHaveBeenCalledOnce();
            expect(creation.restore.mock.invocationCallOrder[0]).toBeLessThan(repository.updateTransport.mock.invocationCallOrder[0]!);
        });

        it('błąd przywrócenia ładunku blokuje wznowienie i socket', async () => {
            repository.findTransportById.mockResolvedValue(makeTransport({ workflowStatus: makeStatus({ code: 'cancelled' }) }));
            const error = new Error('Ładunek już zajęty');
            creation.restore.mockRejectedValue(error);
            await expect(service.patchTransportStatus(30, { status: 'pending', driverId: null }, manager)).rejects.toBe(error);
            expect(repository.updateTransport).not.toHaveBeenCalled();
            expect(broadcast).not.toHaveBeenCalled();
        });
    });
});
