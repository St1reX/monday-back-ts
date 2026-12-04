import type { WorkflowStatus } from '@prisma/client';

import { driverTransportSocketEvents } from '../../drivers/sockets/driversSocketEvents.const.js';
import { palletSocketEvents } from '../sockets/palletsSocketEvents.const.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { assertDepartmentAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { broadcastDriverTransportChange } from '../../drivers/sockets/driversSockets.js';
import { DriverTriggersRepository } from '../../drivers/repository/driverTriggers.repository.js';
import { DriverAutomationService } from '../../drivers/services/driverAutomation.service.js';
import { orderStatusCodes } from '../../orders/constants/orders.const.js';
import {
    warehouseOrderStatusCodes,
    warehouseOrderUsesPallets,
} from '../../warehouse/constants/warehouse.const.js';
import { toPalletResponse } from '../mappers/pallet.mapper.js';
import {
    PalletsRepository,
    type OrderPalletContext,
    type PalletWithDetails,
} from '../repository/pallets.repository.js';
import { palletStatusCodes } from '../constants/pallets.const.js';
import {
    broadcastOrderPalletContentsUpdated,
    broadcastOrderPalletCreated,
    broadcastOrderPalletDeleted,
    broadcastOrderPalletReady,
    broadcastOrderPalletUpdated,
    broadcastOrderPalletWarehouseChange,
} from '../sockets/orderPalletSockets.js';
import type {
    AssignOrderItemPalletRequest,
    AssignOrderPalletItemsRequest,
    CreateOrderPalletRequest,
    ImportOrderPalletRequest,
    PatchPalletRequest,
} from '../types/requests/pallets.request.types.js';
import type {
    PalletOwnerResponse,
    PalletReadyErrorDetails,
    PalletResponse,
} from '../types/responses/pallets.response.types.js';

const palletsRepository = new PalletsRepository();
const driverTriggersRepository = new DriverTriggersRepository();
const driverAutomationService = new DriverAutomationService();

export class OrderPalletsService {
    /** Zwraca palety widoczne dla zamówienia z pozycjami dostępnymi do przypisania, po sprawdzeniu dostępu i obsługi palet. */
    async getPallets(orderId: number, user: AppUser): Promise<PalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.read,
        });
        this.ensureOrderPalletsAvailable(order);
        const pallets = await palletsRepository.findPalletsForOrder(order);

        return pallets.map(toPalletResponse);
    }

    /**
     * Zwraca niezatwierdzone palety magazynu lub innych działów, jeszcze nieprzypisane do tego zamówienia.
     * Wymaga dostępu i edytowalnego zamówienia; bez źródłowego zamówienia magazynowego zwraca pustą listę.
     */
    async getImportablePallets(orderId: number, user: AppUser): Promise<PalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.read,
        });
        this.ensureOrderMutable(order);
        const pallets = await palletsRepository.findImportablePalletsForOrder(order);

        return pallets.map(toPalletResponse);
    }

    /** Zwraca użytkowników przypisanych do działu zamówienia jako kandydatów na właściciela palety, po sprawdzeniu dostępu. */
    async getPalletOwners(orderId: number, user: AppUser): Promise<PalletOwnerResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });

        return palletsRepository.findDepartmentUsers(order.departmentId);
    }

    /**
     * Tworzy paletę działową w trakcie pracy, sprawdzając dostęp, etap zamówienia i przypisanie właściciela do działu.
     * Przypisuje paletę do zamówienia i powiadamia socketami zamówienie działowe oraz powiązany magazyn.
     */
    async addPallet(
        orderId: number,
        input: CreateOrderPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        this.ensureOrderPalletManagementAllowed(order);
        await this.ensurePalletOwnerHasDepartmentAccess(order.departmentId, input.ownerUserId);
        const status = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const createdPallet = await palletsRepository.createOrderPallet(order, input, status.id, user.id);
        const pallet = await palletsRepository.findPalletForOrder(order, createdPallet.id);

        if (!pallet) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono utworzonej palety.');
        }

        broadcastOrderPalletCreated(orderId, pallet.id, toSocketActor(user), sourceClientId);
        broadcastOrderPalletWarehouseChange(order.sourceWarehouseOrderId, palletSocketEvents.changed, orderId, pallet.id, toSocketActor(user), sourceClientId);

        return toPalletResponse(pallet);
    }

    /**
     * Aktualizuje niezatwierdzoną paletę należącą do działu zamówienia po sprawdzeniu dostępu i etapu pracy.
     * Powiadamia socketami zamówienie działowe i powiązany magazyn.
     */
    async patchPallet(
        orderId: number,
        palletId: number,
        input: PatchPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        this.ensureOrderOwnsPallet(order, pallet);

        const updatedPallet = await palletsRepository.updatePallet(palletId, input);

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, toSocketActor(user), sourceClientId);
        broadcastOrderPalletWarehouseChange(order.sourceWarehouseOrderId, palletSocketEvents.changed, orderId, updatedPallet.id, toSocketActor(user), sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    /**
     * Zamyka paletę działową po zakończeniu wszystkich przypisanych do niej pozycji.
     *
     * Preconditions:
     *
     * - Zamówienie i paleta są edytowalne, a paleta nie jest pusta.
     *
     * - Każda pozycja działowa i magazynowa na palecie ma status końcowy.
     *
     * Side effects:
     *
     * - Oznacza zakończenie produkcji i oczekiwanie na odbiór kierowcy, bez potwierdzania dostawy.
     *
     * - Wysyła sockety do widoku zamówienia działowego i powiązanego magazynu.
     * - W tej samej transakcji może utworzyć automatyczne transporty kierowców, a po zapisie wysyła ich sockety.
     *
     * Touches:
     *
     * - Pallets / Orders / Warehouse / Drivers / Sockets.
     *
     * Important:
     *
     * - Zamkniętej palety nie można później edytować, dlatego walidacja zawartości musi poprzedzać zmianę statusu.
     */
    async markPalletReady(
        orderId: number,
        palletId: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        this.ensureOrderOwnsPallet(order, pallet);
        this.ensurePalletNotEmpty(pallet);
        this.ensurePalletItemsReady(pallet);

        const status = await this.ensureStatusExists(palletStatusCodes.waitingForDriverPickup);
        const { pallet: updatedPallet, createdTransports } = await driverTriggersRepository.withDepartmentTransaction(order.departmentId, async (transaction) => {
            const currentOrder = await palletsRepository.findOrderContext(orderId, transaction);
            if (!currentOrder) throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
            this.ensureOrderPalletManagementAllowed(currentOrder);
            const currentPallet = await palletsRepository.findPalletById(pallet.id, transaction);
            if (!currentPallet || !currentPallet.assignments.some((assignment) => assignment.orderId === orderId)) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Paleta nie istnieje w tym zamówieniu.');
            }
            this.ensurePalletUnlocked(currentPallet.workflowStatus);
            this.ensureOrderOwnsPallet(order, currentPallet);
            this.ensurePalletNotEmpty(currentPallet);
            this.ensurePalletItemsReady(currentPallet);
            const now = new Date();
            const confirmedPallet = await palletsRepository.updatePallet(pallet.id, {
                statusId: status.id,
                ready: true,
                readyForTransportAt: now,
                finishedAt: currentPallet.finishedAt ?? now,
            }, transaction);
            const createdTransports = await driverAutomationService.createTransports(transaction, {
                departmentId: order.departmentId,
                createdById: user.id,
            });
            return { pallet: confirmedPallet, createdTransports };
        });
        for (const transport of createdTransports) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.created,
                transport,
                actor: toSocketActor(user),
            });
        }

        broadcastOrderPalletReady(orderId, updatedPallet.id, toSocketActor(user), sourceClientId);
        broadcastOrderPalletWarehouseChange(order.sourceWarehouseOrderId, palletSocketEvents.changed, orderId, updatedPallet.id, toSocketActor(user), sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    /**
     * Zastępuje przypisania pozycji danego zamówienia na palecie wskazanym kompletem.
     *
     * Preconditions:
     *
     * - Paleta i zamówienie są edytowalne, a wszystkie pozycje należą do zamówienia.
     *
     * - Pozycje nie mogą zostać zabrane z ukończonej palety.
     *
     * Side effects:
     *
     * - Przypisuje i odpina pozycje tego zamówienia w jednej transakcji; zachowuje pozycje magazynowe i innych zamówień.
     *
     * - Powiadamia socketami o zmianie zawartości zarówno docelowej, jak i źródłowych palet.
     *
     * Touches:
     *
     * - Pallets / Orders / Warehouse / Sockets.
     */
    async setPalletItems(
        orderId: number,
        palletId: number,
        input: AssignOrderPalletItemsRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        const itemIds = [...new Set(input.itemIds)];
        const items = await palletsRepository.findOrderItemsByIds(orderId, itemIds);

        if (items.length !== itemIds.length) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Jedna z pozycji zamówienia nie istnieje.');
        }

        const lockedSourceItem = items.find((item) =>
            item.palletId &&
            item.palletId !== palletId &&
            item.pallet?.workflowStatus.code !== palletStatusCodes.inProgress,
        );

        if (lockedSourceItem) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można przenieść pozycji z już zgłoszonej palety.');
        }

        await palletsRepository.setOrderPalletItems(orderId, palletId, itemIds);
        const updatedPallet = await this.ensurePalletExists(order, palletId);

        broadcastOrderPalletContentsUpdated(
            orderId,
            [palletId, ...items.map((item) => item.palletId ?? 0)],
            [
                ...pallet.items.map((item) => item.id),
                ...items.map((item) => item.id),
            ],
            toSocketActor(user),
            sourceClientId,
        );
        broadcastOrderPalletWarehouseChange(order.sourceWarehouseOrderId, palletSocketEvents.changed, orderId, palletId, toSocketActor(user), sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    /**
     * Udostępnia paletę magazynową powiązanemu zamówieniu działowemu bez kopiowania jej zawartości.
     *
     * Preconditions:
     *
     * - Zamówienie działowe pochodzi z zamówienia magazynowego, a paleta jest dostępna do importu.
     *
     * Side effects:
     *
     * - Tworzy przypisanie palety do zamówienia działowego i powiadamia jego widok.
     *
     * Important:
     *
     * - Importowana paleta zachowuje wspólną tożsamość magazynową; nie wolno tworzyć jej niezależnej kopii.
     */
    async importPallet(
        orderId: number,
        input: ImportOrderPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        this.ensureOrderPalletManagementAllowed(order);

        if (!order.sourceWarehouseOrderId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'To zamówienie nie jest powiązane z zamówieniem magazynowym.');
        }

        if (await palletsRepository.isPalletAssignedToOrder(orderId, input.palletId)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Ta paleta jest już przypisana do tego zamówienia działowego.');
        }

        const pallet = await palletsRepository.findImportablePalletForOrder(order, input.palletId);

        if (!pallet) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono palety dostępnej do importu.');
        }

        this.ensurePalletUnlocked(pallet.workflowStatus);
        await palletsRepository.assignPalletToOrder(orderId, pallet.id, user.id);
        const importedPallet = await this.ensurePalletExists(order, pallet.id);

        broadcastOrderPalletUpdated(orderId, importedPallet.id, toSocketActor(user), sourceClientId);

        return toPalletResponse(importedPallet);
    }

    /**
     * Usuwa własną, pustą paletę działu.
     *
     * Preconditions:
     *
     * - Paleta jest edytowalna, należy do działu i nie ma żadnych przypisanych pozycji.
     *
     * Side effects:
     *
     * - Usuwa encję palety wraz z jej pustymi przypisaniami.
     *
     * - Wysyła sockety do zamówienia działowego i powiązanego magazynu.
     *
     * Touches:
     *
     * - Pallets / Orders / Warehouse / Sockets.
     *
     * Important:
     *
     * - Dział nie może usunąć palety utworzonej przez inny dział ani palety zawierającej pozycje innego działu lub magazynu.
     */
    async deletePallet(
        orderId: number,
        palletId: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.manage,
        });
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        this.ensureOrderOwnsPallet(order, pallet);

        if (pallet.items.length > 0 || pallet.warehouseItems.length > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można usunąć palety z przypisanymi pozycjami.',
            );
        }

        await palletsRepository.deletePallet(palletId);

        broadcastOrderPalletDeleted(orderId, palletId, toSocketActor(user), sourceClientId);
        broadcastOrderPalletWarehouseChange(order.sourceWarehouseOrderId, palletSocketEvents.changed, orderId, palletId, toSocketActor(user), sourceClientId);
    }

    /**
     * Przypisuje pojedynczą pozycję działową do palety albo zdejmuje z niej przypisanie.
     *
     * Preconditions:
     *
     * - Zamówienie jest edytowalne; jeśli podano expectedUpdatedAt, pozycja nie może być nowsza od tej wersji.
     *
     * - Pozycja nie może zostać przeniesiona z ukończonej palety.
     *
     * Side effects:
     *
     * - Zmienia relację pozycja–paleta i powiadamia widoki wszystkich palet, których dotyczy zmiana.
     *
     * Touches:
     *
     * - Pallets / Orders / Sockets.
     *
     * Important:
     *
     * - `palletId: null` świadomie odpina pozycję; nie należy traktować go jak brakującego parametru.
     */
    async assignItemPallet(
        orderId: number,
        itemId: number,
        input: AssignOrderItemPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        this.ensureOrderPalletManagementAllowed(order);
        const item = (await palletsRepository.findOrderItemsByIds(orderId, [itemId]))[0] ?? null;

        if (!item) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Pozycja zamówienia nie istnieje.');
        }

        this.ensureItemVersion(item.updatedAt, input.expectedUpdatedAt);

        if (
            item.palletId &&
            item.palletId !== input.palletId &&
            item.pallet?.workflowStatus.code !== palletStatusCodes.inProgress
        ) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można przenieść pozycji z już zgłoszonej palety.');
        }

        if (input.palletId) {
            const pallet = await this.ensurePalletExists(order, input.palletId);
            this.ensurePalletUnlocked(pallet.workflowStatus);
        }

        await palletsRepository.assignOrderItemToPallet(orderId, itemId, input.palletId);
        broadcastOrderPalletContentsUpdated(
            orderId,
            [item.palletId ?? 0, input.palletId ?? 0],
            [itemId],
            toSocketActor(user),
            sourceClientId,
        );
    }

    private async ensureOrderExists(orderId: number): Promise<OrderPalletContext> {
        const order = await palletsRepository.findOrderContext(orderId);
        if (order) return order;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
    }

    private async ensurePalletExists(order: OrderPalletContext, palletId: number): Promise<PalletWithDetails> {
        const pallet = await palletsRepository.findPalletForOrder(order, palletId);
        if (pallet) return pallet;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Paleta nie istnieje.');
    }

    private ensurePalletUnlocked(status: WorkflowStatus): void {
        if (status.code === palletStatusCodes.inProgress) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta jest już zatwierdzona i nie można jej edytować.');
    }

    private ensureOrderOwnsPallet(order: OrderPalletContext, pallet: PalletWithDetails): void {
        if (pallet.ownerDepartmentId === order.departmentId) return;

        throw new AppError(ErrorNames.FORBIDDEN, 403, 'Tylko dział-właściciel może zmieniać tę paletę.');
    }

    /** Wymaga edytowalnego zamówienia obsługującego palety, a dla powiązanego magazynu etapu zbierania lub produkcji braków. */
    private ensureOrderPalletManagementAllowed(order: OrderPalletContext): void {
        this.ensureOrderMutable(order);
        this.ensureOrderPalletsAvailable(order);

        if (!order.sourceWarehouseOrder || [
            warehouseOrderStatusCodes.collecting,
            warehouseOrderStatusCodes.inProductionShortages,
        ].includes(order.sourceWarehouseOrder.workflowStatus.code as never)) {
            return;
        }

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Palety zamówienia działowego można edytować wyłącznie podczas zbierania lub produkcji braków powiązanego zamówienia magazynowego.',
        );
    }

    private ensureOrderPalletsAvailable(order: OrderPalletContext): void {
        if (order.sourceWarehouseOrder && !warehouseOrderUsesPallets(order.sourceWarehouseOrder.orderType)) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Palety nie są dostępne dla tego typu zamówienia magazynowego.',
            );
        }
    }

    private ensureOrderMutable(order: OrderPalletContext): void {
        if (order.isArchived) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać archiwalnego zamówienia.');
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać zamówienia wysłanego na magazyn.');
        }

    }

    /** Odrzuca nieaktualną wersję pozycji tylko wtedy, gdy podano expectedUpdatedAt. */
    private ensureItemVersion(updatedAt: Date, expectedUpdatedAt?: string): void {
        if (!expectedUpdatedAt || updatedAt.getTime() <= new Date(expectedUpdatedAt).getTime()) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Pozycja zamówienia została zmieniona przez innego użytkownika.',
            true,
            { updatedAt: updatedAt.toISOString() },
        );
    }

    private ensurePalletNotEmpty(pallet: PalletWithDetails): void {
        if (pallet.items.length > 0 || pallet.warehouseItems.length > 0) return;

        const details: PalletReadyErrorDetails = {
            type: 'PALLET_READY_VALIDATION',
            hasItems: false,
            notReadyItems: 0,
        };

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Paleta jest pusta. Dodaj pozycje przed jej ukończeniem.',
            true,
            details,
        );
    }

    private ensurePalletItemsReady(pallet: PalletWithDetails): void {
        const notReadyItemsCount = [...pallet.items, ...pallet.warehouseItems]
            .filter((item) => !item.workflowStatus?.isTerminal)
            .length;

        if (notReadyItemsCount === 0) return;

        const details: PalletReadyErrorDetails = {
            type: 'PALLET_READY_VALIDATION',
            hasItems: true,
            notReadyItems: notReadyItemsCount,
        };

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            `Nie można ukończyć palety. ${notReadyItemsCount} ${
                notReadyItemsCount === 1
                    ? 'pozycja nie ma statusu końcowego'
                    : 'pozycji nie ma statusu końcowego'
            }.`,
            true,
            details,
        );
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await palletsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status palety nie istnieje.');
    }

    private async ensurePalletOwnerHasDepartmentAccess(
        departmentId: number,
        ownerUserId: number,
    ): Promise<void> {
        const users = await palletsRepository.findDepartmentUsers(departmentId);

        if (users.some((user) => user.id === ownerUserId)) return;

        throw new AppError(
            ErrorNames.VALIDATION_ERROR,
            422,
            'Wybrany właściciel nie ma dostępu do działu zamówienia.',
        );
    }
}
