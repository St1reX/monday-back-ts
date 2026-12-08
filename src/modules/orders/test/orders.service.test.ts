import type { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverTriggersRepository } from '../../drivers/repository/driverTriggers.repository.js';
import type { DriverAutomationService } from '../../drivers/services/driverAutomation.service.js';
import type { EmailService } from '../../email/services/email.service.js';
import type { OrdersRepository } from '../repository/orders.repository.js';
import { OrdersService } from '../services/orders.service.js';
import { orderStatusCodes } from '../constants/orders.const.js';
import { makeItem, makeOrder, makeReadyOrder, makeStatus, makeVisiblePallet, user } from './orders.fixtures.js';

const repository = vi.hoisted(() => ({
    findOrderById: vi.fn<OrdersRepository['findOrderById']>(),
    findOrderReadySummary: vi.fn<OrdersRepository['findOrderReadySummary']>(),
    findVisiblePallets: vi.fn<OrdersRepository['findVisiblePallets']>(),
    findStatusByCode: vi.fn<OrdersRepository['findStatusByCode']>(),
    findWarehouseItemStatusByCode: vi.fn<OrdersRepository['findWarehouseItemStatusByCode']>(),
    findPalletStatusByCode: vi.fn<OrdersRepository['findPalletStatusByCode']>(),
    markReadyForWarehouse: vi.fn<OrdersRepository['markReadyForWarehouse']>(),
    markReadyForWarehouseWithoutPallets: vi.fn<OrdersRepository['markReadyForWarehouseWithoutPallets']>(),
    updateOrderMetadata: vi.fn<OrdersRepository['updateOrderMetadata']>(),
    deleteOrderPermanently: vi.fn<OrdersRepository['deleteOrderPermanently']>(),
}));
const effects = vi.hoisted(() => ({
    transaction: vi.fn<DriverTriggersRepository['withDepartmentTransaction']>(),
    lock: vi.fn(), transports: vi.fn<DriverAutomationService['createTransports']>(),
    email: vi.fn<EmailService['sendDepartmentOrderReady']>(),
    ready: vi.fn(), updated: vi.fn(), warehouse: vi.fn(), driver: vi.fn(),
    warn: vi.fn(), error: vi.fn(),
}));
vi.mock('../repository/orders.repository.js', () => ({
    OrdersRepository: class {
        findOrderById = repository.findOrderById;
        findOrderReadySummary = repository.findOrderReadySummary;
        findVisiblePallets = repository.findVisiblePallets;
        findStatusByCode = repository.findStatusByCode;
        findWarehouseItemStatusByCode = repository.findWarehouseItemStatusByCode;
        findPalletStatusByCode = repository.findPalletStatusByCode;
        markReadyForWarehouse = repository.markReadyForWarehouse;
        markReadyForWarehouseWithoutPallets = repository.markReadyForWarehouseWithoutPallets;
        updateOrderMetadata = repository.updateOrderMetadata;
        deleteOrderPermanently = repository.deleteOrderPermanently;
    },
}));
vi.mock('../../drivers/repository/driverTriggers.repository.js', () => ({
    DriverTriggersRepository: class { withDepartmentTransaction = effects.transaction; },
}));
vi.mock('../../drivers/services/driverAutomation.service.js', () => ({
    DriverAutomationService: class { createTransports = effects.transports; },
}));
vi.mock('../../email/services/email.service.js', () => ({
    EmailService: class { sendDepartmentOrderReady = effects.email; },
}));
vi.mock('../../warehouse/repository/warehouseOrder.lock.js', () => ({ lockWarehouseOrder: effects.lock }));
vi.mock('../sockets/orderSockets.js', () => ({ broadcastOrderUpdated: effects.updated, broadcastOrderReadyForWarehouse: effects.ready }));
vi.mock('../../warehouse/sockets/warehouseSockets.js', () => ({ broadcastWarehouseChange: effects.warehouse }));
vi.mock('../../drivers/sockets/driversSockets.js', () => ({ broadcastDriverTransportChange: effects.driver }));
vi.mock('../../products/uploads/products.upload.js', () => ({ getProductFilesArchive: vi.fn() }));
vi.mock('../../../config/env.js', () => ({
    isDevelopment: false, frontendUrl: 'https://app.test/', env: { NOTIFICATION_EMAILS_RECIPIENTS: ['test@example.com'] },
}));
vi.mock('../../../config/logger/appLogger.js', () => ({ appLogger: { warn: effects.warn, error: effects.error } }));
vi.mock('../../../config/logger/errorLogger.js', () => ({ errorLogger: { error: vi.fn() } }));

// Transakcja jest tylko identyfikatorem przekazywanym mockom; nie wykonuje zapytań.
const transaction = {} as Prisma.TransactionClient;
const service = new OrdersService();

beforeEach(() => {
    vi.resetAllMocks();
    repository.findOrderById.mockResolvedValue(makeOrder());
    repository.findOrderReadySummary.mockResolvedValue(makeReadyOrder());
    repository.findVisiblePallets.mockResolvedValue([]);
    repository.findStatusByCode.mockResolvedValue(makeStatus({ id: 6, code: orderStatusCodes.sentToWarehouse }));
    repository.findWarehouseItemStatusByCode.mockResolvedValue(makeStatus({ id: 7 }));
    repository.findPalletStatusByCode.mockImplementation(async (code) => makeStatus({ id: code === 'in_progress' ? 8 : 9, code }));
    repository.markReadyForWarehouse.mockResolvedValue(makeOrder());
    repository.markReadyForWarehouseWithoutPallets.mockResolvedValue(makeOrder());
    repository.updateOrderMetadata.mockResolvedValue(makeOrder());
    effects.transaction.mockImplementation(async <T>(_id: number, operation: (tx: Prisma.TransactionClient) => Promise<T>) => operation(transaction));
    effects.transports.mockResolvedValue([]);
    effects.email.mockResolvedValue(undefined);
});

describe('OrdersService', () => {
    describe.each([
        { name: 'patchOrderFromMenu', run: () => service.patchOrderFromMenu(1, { notes: 'Notatka' }, user) },
        { name: 'deleteOrderPermanently', run: () => service.deleteOrderPermanently(1, user) },
    ])('$name — zabezpieczenia', ({ run }) => {
        it.each([
            { order: null, code: 404 },
            { order: makeOrder({ isArchived: true }), code: 409 },
            { order: makeOrder({ workflowStatus: makeStatus({ code: orderStatusCodes.sentToWarehouse }) }), code: 409 },
            { order: makeOrder({ department: { ...makeOrder().department, slug: 'other' } }), code: 403 },
        ])('blokuje niedozwoloną operację ($code)', async ({ order, code }) => {
            repository.findOrderById.mockResolvedValue(order);

            await expect(run()).rejects.toMatchObject({ statusCode: code });
            expect(repository.updateOrderMetadata).not.toHaveBeenCalled();
            expect(repository.deleteOrderPermanently).not.toHaveBeenCalled();
            expect(effects.updated).not.toHaveBeenCalled();
        });
    });

    it('nie rozsyła zmiany metadanych po błędzie zapisu', async () => {
        const error = new Error('Błąd zapisu');
        repository.updateOrderMetadata.mockRejectedValue(error);

        await expect(service.patchOrderFromMenu(1, { notes: 'Notatka' }, user)).rejects.toBe(error);
        expect(effects.updated).not.toHaveBeenCalled();
    });

    describe('markReadyForWarehouse', () => {
        it.each([
            { reason: 'brak zamówienia', order: null, code: 404 },
            { reason: 'archiwalne', order: makeReadyOrder({ isArchived: true }), code: 400 },
            { reason: 'już wysłane', order: makeReadyOrder({ workflowStatus: makeStatus({ code: orderStatusCodes.sentToWarehouse }) }), code: 409 },
            { reason: 'puste', order: makeReadyOrder({ items: [] }), code: 409 },
            { reason: 'nieukończona pozycja', order: makeReadyOrder({ items: [makeItem()] }), code: 409 },
            { reason: 'brak palety', order: makeReadyOrder({ items: [makeItem({ workflowStatus: makeStatus(), palletId: null })] }), code: 409 },
            { reason: 'brak dostępu', order: makeReadyOrder({ department: { ...makeOrder().department, slug: 'other' } }), code: 403 },
        ])('odrzuca zgłoszenie: $reason', async ({ order, code }) => {
            repository.findOrderReadySummary.mockResolvedValue(order);

            await expect(service.markReadyForWarehouse(1, user)).rejects.toMatchObject({ statusCode: code });
            expect(effects.transaction).not.toHaveBeenCalled();
            expect(repository.markReadyForWarehouse).not.toHaveBeenCalled();
            expect(effects.ready).not.toHaveBeenCalled();
            expect(effects.email).not.toHaveBeenCalled();
        });

        it('zwraca szczegóły wszystkich przeszkód dla interfejsu', async () => {
            repository.findOrderReadySummary.mockResolvedValue(makeReadyOrder({ items: [makeItem({ palletId: null })] }));
            repository.findVisiblePallets.mockResolvedValue([makeVisiblePallet()]);

            await expect(service.markReadyForWarehouse(1, user)).rejects.toMatchObject({
                statusCode: 409,
                details: { type: 'READY_FOR_WAREHOUSE_VALIDATION', hasItems: true, notReadyItems: 1, unassignedItems: 1, notReadyPallets: 1 },
            });
            expect(effects.transaction).not.toHaveBeenCalled();
        });

        it('ponownie sprawdza zamówienie po blokadzie i synchronizuje tylko powiązane pozycje magazynu', async () => {
            repository.findOrderReadySummary.mockResolvedValue(makeReadyOrder({ items: [
                makeItem({ workflowStatus: makeStatus() }),
                makeItem({ id: 3, sourceWarehouseOrderItemId: null, sourceWarehouseOrderItem: null, workflowStatus: makeStatus() }),
            ] }));

            await expect(service.markReadyForWarehouse(1, user, 'client-1')).resolves.toMatchObject({ id: 1 });

            expect(effects.lock).toHaveBeenCalledExactlyOnceWith(transaction, 20);
            expect(repository.findOrderReadySummary).toHaveBeenNthCalledWith(2, 1, transaction);
            expect(effects.lock.mock.invocationCallOrder[0]).toBeLessThan(repository.findOrderReadySummary.mock.invocationCallOrder[1]!);
            expect(repository.markReadyForWarehouse).toHaveBeenCalledExactlyOnceWith({
                orderId: 1, orderStatusId: 6, warehouseItemStatusId: 7, sourceWarehouseOrderItemIds: [30],
            }, transaction);
            expect(effects.transports).toHaveBeenCalledWith(transaction, { departmentId: 1, createdById: 1, flushOrderId: 1 });
            expect(effects.ready).toHaveBeenCalledExactlyOnceWith(1, { id: 1, username: 'jan' }, 'client-1');
            expect(effects.warehouse).toHaveBeenCalledWith(expect.objectContaining({ warehouseOrderId: 20, departmentOrderIds: [1], sourceClientId: 'client-1' }));
            expect(effects.email).toHaveBeenCalledWith(expect.objectContaining({ warehouseOrderUrl: 'https://app.test/magazyn/zamowienia/20' }));
        });

        it('odrzuca ponowne zgłoszenie wykryte po uzyskaniu blokady bez zapisu i powiadomień', async () => {
            repository.findOrderReadySummary
                .mockResolvedValueOnce(makeReadyOrder())
                .mockResolvedValueOnce(makeReadyOrder({ workflowStatus: makeStatus({ code: orderStatusCodes.sentToWarehouse }) }));

            await expect(service.markReadyForWarehouse(1, user)).rejects.toMatchObject({ statusCode: 409 });
            expect(repository.markReadyForWarehouse).not.toHaveBeenCalled();
            expect(effects.transports).not.toHaveBeenCalled();
            expect(effects.ready).not.toHaveBeenCalled();
            expect(effects.email).not.toHaveBeenCalled();
        });

        it('małe zamówienie nie wymaga przypisania pozycji do palety', async () => {
            repository.findOrderReadySummary.mockResolvedValue(makeReadyOrder({
                sourceWarehouseOrder: { orderType: 'SMALL', noContainers: false },
                items: [makeItem({ workflowStatus: makeStatus(), palletId: null })],
            }));

            await service.markReadyForWarehouse(1, user);

            expect(repository.findVisiblePallets).not.toHaveBeenCalled();
            expect(repository.markReadyForWarehouse).toHaveBeenCalledOnce();
        });

        it('tryb noContainers wybiera automatyczne przypisanie palety', async () => {
            repository.findOrderReadySummary.mockResolvedValue(makeReadyOrder({
                sourceWarehouseOrder: { orderType: 'BULK', noContainers: true },
                items: [makeItem({ workflowStatus: makeStatus(), palletId: null })],
            }));

            await service.markReadyForWarehouse(1, user);

            expect(repository.markReadyForWarehouse).not.toHaveBeenCalled();
            expect(repository.markReadyForWarehouseWithoutPallets).toHaveBeenCalledWith(expect.objectContaining({
                departmentId: 1, departmentPalletPrefix: 'PRO', sourceWarehouseOrderId: 20,
                palletInProgressStatusId: 8, palletWaitingForPickupStatusId: 9,
            }), transaction);
        });

        it('blokuje automatyczne przypisanie bez wymaganych statusów palet', async () => {
            repository.findOrderReadySummary.mockResolvedValue(makeReadyOrder({ sourceWarehouseOrder: { orderType: 'BULK', noContainers: true } }));
            repository.findPalletStatusByCode.mockResolvedValue(null);

            await expect(service.markReadyForWarehouse(1, user)).rejects.toMatchObject({ statusCode: 400 });
            expect(effects.transaction).not.toHaveBeenCalled();
        });

        it('brak statusu docelowego zamówienia blokuje zapis', async () => {
            repository.findStatusByCode.mockResolvedValue(null);

            await expect(service.markReadyForWarehouse(1, user)).rejects.toMatchObject({ statusCode: 400 });
            expect(effects.transaction).not.toHaveBeenCalled();
        });

        it('nie wysyła powiadomień po błędzie automatyzacji transportów w transakcji', async () => {
            const error = new Error('Błąd automatyzacji');
            effects.transports.mockRejectedValue(error);

            await expect(service.markReadyForWarehouse(1, user)).rejects.toBe(error);
            expect(effects.ready).not.toHaveBeenCalled();
            expect(effects.warehouse).not.toHaveBeenCalled();
            expect(effects.email).not.toHaveBeenCalled();
        });

        it('błąd e-maila nie cofa poprawnego przekazania zamówienia', async () => {
            effects.email.mockRejectedValue(new Error('SMTP niedostępne'));

            await expect(service.markReadyForWarehouse(1, user)).resolves.toMatchObject({ id: 1 });
            expect(effects.error).toHaveBeenCalledOnce();
        });
    });
});
