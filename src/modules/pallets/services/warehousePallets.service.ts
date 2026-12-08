import type { WorkflowStatus } from '@prisma/client';

import { palletSocketEvents } from '../sockets/palletsSocketEvents.const.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import {
    warehouseItemStatusCodes,
    warehouseOrderStatusCodes,
    warehouseOrderUsesPallets,
} from '../../warehouse/constants/warehouse.const.js';
import { toWarehouseOrderResponse } from '../../warehouse/mappers/warehouseOrder.mapper.js';
import { WarehouseOrdersRepository } from '../../warehouse/repository/warehouseOrders.repository.js';
import { toPalletItemResponse, toPalletResponse } from '../mappers/pallet.mapper.js';
import {
    PalletsRepository,
    type PalletWithDetails,
    type WarehousePalletContext,
} from '../repository/pallets.repository.js';
import {
    palletItemSourceTypes,
    palletStatusCodes,
    palletStatusScope,
} from '../constants/pallets.const.js';
import type {
    AddWarehousePalletItemRequest,
    CreatePalletRequest,
    FinalizeWarehouseNoPalletsTransportRequest,
    FinalizeWarehousePalletsTransportRequest,
    PatchWarehousePalletRequest,
    PatchPalletStatusRequest,
} from '../types/requests/pallets.request.types.js';
import type {
    DeletePalletResponse,
    PalletItemResponse,
    PalletResponse,
} from '../types/responses/pallets.response.types.js';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';
import { StatusesRepository } from '../../statuses/repository/statuses.repository.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const palletsRepository = new PalletsRepository();
const warehouseOrdersRepository = new WarehouseOrdersRepository();
const statusesRepository = new StatusesRepository();

export class WarehousePalletsService {
    /** Zwraca aktywne globalne statusy palet po sprawdzeniu, że zamówienie obsługuje palety. */
    async getStatuses(orderId: number): Promise<StatusResponse[]> {
        await this.ensureWarehouseOrderCanUsePallets(orderId);
        const statuses = await statusesRepository.findStatuses({ scope: palletStatusScope, departmentId: null, active: true });

        return statuses.map(toStatusResponse);
    }

    /** Zwraca palety zamówienia obsługującego palety wraz z pozycjami dostępnymi do przypisania na aktualnym etapie. */
    async getPallets(orderId: number): Promise<PalletResponse[]> {
        await this.ensureWarehouseOrderCanUsePallets(orderId);
        const pallets = await palletsRepository.findPalletsForWarehouseOrder(orderId);

        return pallets.map(toPalletResponse);
    }

    /** Zwraca paletę z pozycjami po sprawdzeniu jej przynależności do zamówienia i obsługi palet. */
    async getPallet(orderId: number, palletId: number): Promise<PalletResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);

        return toPalletResponse(pallet);
    }

    /** Tworzy paletę magazynową z kolejną wolną nazwą M podczas zbierania lub produkcji braków i wysyła socket zmiany. */
    async addPallet(orderId: number, input: CreatePalletRequest, user: AppUser | undefined, sourceClientId?: string): Promise<PalletResponse> {
        const order = await this.ensureWarehouseOrderCanUsePallets(orderId);
        this.ensureWarehousePalletManagementAllowed(order);
        const status = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const pallet = await palletsRepository.createWarehousePallet(orderId, input, status.id, user?.id ?? null);
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId: pallet.id, actor: toSocketActor(user), sourceClientId });

        return toPalletResponse(pallet);
    }

    /**
     * Aktualizuje dane palety podczas zbierania lub produkcji braków, dopuszczając także zmianę jej statusu.
     * Przy zmianie statusu uzupełnia lub czyści gotowość, daty i autorów odbioru oraz dostawy; wysyła socket do magazynu i przypisanych działów.
     */
    async patchPallet(
        orderId: number,
        palletId: number,
        input: PatchWarehousePalletRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        this.ensureWarehousePalletManagementAllowed(await this.ensureWarehouseOrderCanUsePallets(orderId));
        const pallet = await this.ensurePalletExists(orderId, palletId);
        const { status: statusCode, ...data } = input;
        const status = statusCode !== undefined && statusCode !== pallet.workflowStatus.code
            ? await this.ensureStatusExists(statusCode)
            : null;
        const ready = statusCode !== palletStatusCodes.inProgress;
        const delivered = statusCode === palletStatusCodes.deliveredByDriver;
        const pickedUp = statusCode === palletStatusCodes.pickedUpByDriver || delivered;
        const now = new Date();
        const updatedPallet = await palletsRepository.updatePallet(palletId, {
            ...data,
            ...(status ? {
                statusId: status.id,
                ready,
                readyForTransportAt: ready ? (pallet.readyForTransportAt ?? now) : null,
                finishedAt: ready ? (pallet.finishedAt ?? now) : null,
                pickedUpAt: pickedUp ? (pallet.pickedUpAt ?? now) : null,
                pickedUpById: pickedUp ? (pallet.pickedUpById ?? user?.id ?? null) : null,
                deliveredAt: delivered ? (pallet.deliveredAt ?? now) : null,
                deliveredById: delivered ? (pallet.deliveredById ?? user?.id ?? null) : null,
            } : {}),
        });
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: pallet.assignments.map((assignment) => assignment.orderId) });

        return toPalletResponse(updatedPallet);
    }

    /**
     * Zatwierdza niepustą paletę magazynową w trakcie pracy, wymagając statusów końcowych wszystkich pozycji działowych i magazynowych.
     * Zapisuje gotowość do odbioru i daty zakończenia, a następnie wysyła socket; palety działowe wymagają zatwierdzenia na dziale.
     */
    async patchPalletStatus(
        orderId: number,
        palletId: number,
        input: PatchPalletStatusRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        this.ensureWarehousePalletManagementAllowed(await this.ensureWarehouseOrderCanUsePallets(orderId));
        const pallet = await this.ensurePalletExists(orderId, palletId);
        if (pallet.ownerDepartmentId !== null) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Palety działowe należy zatwierdzać na dziale.');
        }
        this.ensurePalletUnlocked(pallet.workflowStatus);
        const items = [...pallet.items, ...pallet.warehouseItems];
        if (items.length === 0 || items.some((item) => !item.workflowStatus?.isTerminal)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta musi zawierać wyłącznie ukończone pozycje przed zgłoszeniem do odbioru.');
        }
        const status = await this.ensureStatusExists(input.status);
        const now = new Date();
        const updatedPallet = await palletsRepository.updatePallet(palletId, {
            statusId: status.id,
            ready: true,
            readyForTransportAt: now,
            finishedAt: pallet.finishedAt ?? now,
        });
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: pallet.assignments.map((assignment) => assignment.orderId) });

        return toPalletResponse(updatedPallet);
    }

    /**
     * Usuwa paletę magazynową, która nie jest używana przez żaden dział.
     *
     * Preconditions:
     *
     * - Zamówienie i paleta są edytowalne.
     *
     * - Paleta nie ma pozycji magazynowych ani działowych oraz nie jest przypisana do zamówienia działowego.
     *
     * Side effects:
     *
     * - Trwale usuwa paletę i wysyła zmianę do widoku magazynu.
     *
     * Important:
     *
     * - Przypisania działowe trzeba najpierw odpiąć osobno; odpięcie jest możliwe tylko dla działu bez pozycji na palecie.
     */
    async deletePallet(orderId: number, palletId: number, user: AppUser | undefined, sourceClientId?: string): Promise<DeletePalletResponse> {
        this.ensureWarehousePalletManagementAllowed(await this.ensureWarehouseOrderCanUsePallets(orderId));
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (pallet.items.length > 0 || pallet.warehouseItems.length > 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można usunąć palety z przypisanymi pozycjami.');
        }

        if (pallet.assignments.length > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można usunąć palety przypisanej do działu. Najpierw usuń wszystkie przypisania działowe.',
            );
        }

        await palletsRepository.deletePallet(palletId);
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId });

        return { message: 'Paleta została usunięta.' };
    }

    /**
     * Dodaje pozycję do palety w trakcie zbierania albo obsługi braków.
     *
     * Preconditions:
     *
     * - Paleta, pozycja i zamówienie są edytowalne w aktualnym etapie workflow.
     *
     * - Pozycja nie jest już przypisana do innej palety.
     *
     * - Podczas obsługi braków pozycja musi być przekazana do zamówienia działowego przypisanego do palety.
     *
     * Side effects:
     *
     * - Podczas zbierania przypisuje pozycję magazynową i zmienia jej status na zebraną.
     *
     * - Podczas obsługi braków przypisuje powiązaną pozycję działową bez zmiany statusu magazynowego.
     *
     * - Wysyła zmianę do magazynu oraz wszystkich działów przypisanych do palety.
     *
     * Touches:
     *
     * - Warehouse / Pallets / Orders / Sockets.
     *
     * Important:
     *
     * - Podczas zbierania magazyn może kompletować paletę niezależnie od działu.
     */
    async addItem(
        orderId: number,
        palletId: number,
        input: AddWarehousePalletItemRequest,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<PalletItemResponse> {
        const order = await this.ensureWarehouseOrderAllowsItemPalletAssignment(orderId);
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages) {
            const departmentOrderItem = await palletsRepository.findDepartmentOrderItem(
                orderId,
                pallet.assignments.map((assignment) => assignment.orderId),
                { sourceWarehouseOrderItemId: input.itemId },
            );

            if (!departmentOrderItem) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pozycji przekazanej do produkcji.');
            }

            if (departmentOrderItem.palletId) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja jest już przypisana do palety.');
            }

            await palletsRepository.assignOrderItemToPallet(departmentOrderItem.orderId, departmentOrderItem.id, palletId);
            broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: pallet.assignments.map((assignment) => assignment.orderId) });

            return toPalletItemResponse(departmentOrderItem, palletItemSourceTypes.order);
        }

        const warehouseItem = await this.ensureWarehouseItemExists(orderId, input.itemId);
        if (warehouseItem.palletId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja jest już przypisana do palety.');
        }
        const collectedStatus = await this.ensureWarehouseItemStatusExists(warehouseItemStatusCodes.collected);
        const item = await palletsRepository.addWarehouseItemToPallet({
            itemId: input.itemId,
            palletId,
            collectedStatusId: collectedStatus.id,
        });
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: pallet.assignments.map((assignment) => assignment.orderId) });

        return toPalletItemResponse(item, palletItemSourceTypes.warehouse);
    }

    /**
     * Zdejmuje pozycję z palety i, podczas zbierania, przywraca ją do stanu niezebranego.
     *
     * Preconditions:
     *
     * - Pozycja należy do wskazanej, nieukończonej palety.
     *
     * - Zamówienie pozwala jeszcze na zmianę przypisania pozycji.
     *
     * Side effects:
     *
     * - Podczas zbierania usuwa przypisanie pozycji magazynowej i cofa status zebrania.
     *
     * - Podczas obsługi braków odpina wyłącznie powiązaną pozycję działową.
     *
     * - Wysyła zmianę do magazynu i działów powiązanych z paletą.
     *
     * Touches:
     *
     * - Warehouse / Pallets / Orders / Sockets.
     */
    async removeItem(
        orderId: number,
        palletId: number,
        itemId: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<PalletItemResponse> {
        const order = await this.ensureWarehouseOrderAllowsItemPalletAssignment(orderId);
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages) {
            const departmentOrderItem = await palletsRepository.findDepartmentOrderItem(
                orderId,
                pallet.assignments.map((assignment) => assignment.orderId),
                { sourceWarehouseOrderItemId: itemId },
            );

            if (!departmentOrderItem) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pozycji przekazanej do produkcji.');
            }

            if (departmentOrderItem.palletId !== palletId) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Ta pozycja nie jest przypisana do wskazanej palety.');
            }

            await palletsRepository.assignOrderItemToPallet(departmentOrderItem.orderId, departmentOrderItem.id, null);
            broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: pallet.assignments.map((assignment) => assignment.orderId) });

            return toPalletItemResponse(departmentOrderItem, palletItemSourceTypes.order);
        }

        const item = await this.ensureWarehouseItemExists(orderId, itemId);
        if (item.palletId !== palletId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Ta pozycja nie jest przypisana do wskazanej palety.');
        }

        const notCollectedStatus = await this.ensureWarehouseItemStatusExists(warehouseItemStatusCodes.notCollected);
        const updatedItem = await palletsRepository.removeWarehouseItemFromPallet({
            itemId,
            notCollectedStatusId: notCollectedStatus.id,
        });
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: pallet.assignments.map((assignment) => assignment.orderId) });

        return toPalletItemResponse(updatedItem, palletItemSourceTypes.warehouse);
    }

    /**
     * Przypisuje paletę magazynową do zamówienia działowego, aby dział mógł pracować na wspólnej palecie.
     *
     * Preconditions:
     *
     * - Użytkownik jest zalogowany, a paleta i niearchiwalne zamówienie działowe należą do tego samego zamówienia magazynowego.
     *
     * - Paleta pozostaje w statusie edytowalnym i nie ma już tego przypisania.
     *
     * Side effects:
     *
     * - Tworzy relację paleta–zamówienie działowe z użytkownikiem przypisującym.
     *
     * - Wysyła socket do magazynu i wskazanego działu.
     *
     * Touches:
     *
     * - Warehouse / Pallets / Orders / Sockets.
     *
     * Important:
     *
     * - Relacja nie kopiuje palety; zmiany jej zawartości pozostają wspólne dla magazynu i działu.
     */
    async assignPalletToDepartmentOrder(
        orderId: number,
        palletId: number,
        departmentOrderId: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        this.ensureWarehousePalletManagementAllowed(await this.ensureWarehouseOrderCanUsePallets(orderId));
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (!user) {
            throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Wymagane jest zalogowanie użytkownika.');
        }

        const belongsToWarehouseOrder = await palletsRepository.warehouseOrderHasDepartmentOrder(
            orderId,
            departmentOrderId,
        );
        if (!belongsToWarehouseOrder) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia działowego tego zamówienia magazynowego.');
        }

        if (pallet.assignments.some((assignment) => assignment.orderId === departmentOrderId)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta jest już przypisana do tego zamówienia działowego.');
        }

        await palletsRepository.assignPalletToOrder(departmentOrderId, palletId, user.id);
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: [departmentOrderId] });
        const updatedPallet = await this.ensurePalletExists(orderId, palletId);

        return toPalletResponse(updatedPallet);
    }

    /**
     * Odpina paletę magazynową od zamówienia działowego bez usuwania samej palety.
     *
     * Preconditions:
     *
     * - Paleta i zamówienie działowe należą do tego samego zamówienia magazynowego.
     *
     * - Paleta nie jest ukończona, a dział nie ma na niej przypisanych pozycji.
     *
     * Side effects:
     *
     * - Usuwa wyłącznie pustą relację paleta–zamówienie działowe.
     *
     * - Wysyła socket do magazynu i odpiętego działu.
     *
     * Important:
     *
     * - Po odpięciu paleta oraz jej pozycje nadal należą do magazynu; nie wolno usuwać ich razem z relacją.
     *
     * - Pozycje innych działów i pozycje magazynowe nie blokują odpięcia tego działu.
     */
    async removePalletDepartmentOrderAssignment(
        orderId: number,
        palletId: number,
        departmentOrderId: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        this.ensureWarehousePalletManagementAllowed(await this.ensureWarehouseOrderCanUsePallets(orderId));
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        const belongsToWarehouseOrder = await palletsRepository.warehouseOrderHasDepartmentOrder(
            orderId,
            departmentOrderId,
        );
        if (!belongsToWarehouseOrder) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia działowego tego zamówienia magazynowego.');
        }

        if (await palletsRepository.hasOrderItemsOnPallet(departmentOrderId, palletId)) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można odpiąć palety: dział ma na niej przypisane pozycje.',
            );
        }

        await palletsRepository.unassignOrderPallet(departmentOrderId, palletId);
        broadcastWarehouseChange({ eventName: palletSocketEvents.changed, warehouseOrderId: orderId, palletId, actor: toSocketActor(user), sourceClientId, departmentOrderIds: [departmentOrderId] });
        const updatedPallet = await this.ensurePalletExists(orderId, palletId);

        return toPalletResponse(updatedPallet);
    }

    /**
     * Finalizuje transport standardowego zamówienia na fizycznych paletach.
     *
     * Preconditions:
     *
     * - Zamówienie może korzystać z palet i wszystkie palety mają podaną wagę.
     *
     * Side effects:
     *
     * - Zapisuje wagi i zmienia status zamówienia magazynowego, bez zgłaszania przewozu kierowcy.
     *
     * Touches:
     *
     * - Warehouse / Pallets / Orders / Sockets.
     */
    async finalizePalletsTransport(
        orderId: number,
        input: FinalizeWarehousePalletsTransportRequest,
        user: AppUser | undefined,
    ) {
        const order = await this.ensureWarehouseOrderCanUsePallets(orderId);

        if (order.noContainers) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'To zamówienie jest w trybie bez palet.');
        }

        this.ensureWarehouseOrderReadyForTransportWeights(order);
        await this.ensurePalletWeightsMatchOrder(orderId, input.pallets);
        const waitingForTransportStatus = await this.ensureWarehouseOrderStatusExists(warehouseOrderStatusCodes.waitingForTransport);
        await palletsRepository.finalizeWarehousePalletsTransport({
            orderId,
            weights: input.pallets,
            waitingForTransportStatusId: waitingForTransportStatus.id,
        });

        const updatedOrder = await this.getUpdatedWarehouseOrder(orderId);
        broadcastWarehouseChange({
            eventName: palletSocketEvents.changed,
            warehouseOrderId: orderId,
            departmentOrderIds: updatedOrder.departmentOrders.map((departmentOrder) => departmentOrder.id),
            actor: toSocketActor(user),
        });
        return toWarehouseOrderResponse(updatedOrder, true);
    }

    /**
     * Finalizuje transport zamówienia w trybie bez palet na podstawie ręcznych deklaracji wag.
     *
     * Preconditions:
     *
     * - Standardowe zamówienie działa w trybie bez palet i jest na etapie produkcji braków.
     * - Wejście zawiera co najmniej jedną deklarację wagi, zgodnie ze schematem żądania.
     *
     * Side effects:
     *
     * - Zastępuje palety magazynowe nowymi paletami M01, M02 itd., po jednej na deklarację wagi, zachowując palety działowe.
     * - Przypisuje wszystkie pozycje magazynowe do nowej M01, przełącza zamówienie do oczekiwania na transport i wysyła socket.
     *
     * Important:
     *
     * - Liczba deklaracji określa liczbę nowych palet magazynowych; nie jest porównywana z wcześniejszą liczbą palet.
     */
    async finalizeNoPalletsTransport(
        orderId: number,
        input: FinalizeWarehouseNoPalletsTransportRequest,
        user: AppUser | undefined,
    ) {
        const order = await this.ensureWarehouseOrderCanUsePallets(orderId);

        if (!order.noContainers) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'To zamówienie nie jest w trybie bez palet.');
        }

        this.ensureWarehouseOrderReadyForTransportWeights(order);
        const initialPalletStatus = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const waitingForTransportStatus = await this.ensureWarehouseOrderStatusExists(warehouseOrderStatusCodes.waitingForTransport);
        await palletsRepository.finalizeWarehouseNoPalletsTransport({
            orderId,
            weights: input.pallets.map((pallet) => pallet.manualWeightKg),
            initialPalletStatusId: initialPalletStatus.id,
            waitingForTransportStatusId: waitingForTransportStatus.id,
        });

        const updatedOrder = await this.getUpdatedWarehouseOrder(orderId);
        broadcastWarehouseChange({
            eventName: palletSocketEvents.changed,
            warehouseOrderId: orderId,
            departmentOrderIds: updatedOrder.departmentOrders.map((departmentOrder) => departmentOrder.id),
            actor: toSocketActor(user),
        });
        return toWarehouseOrderResponse(updatedOrder, true);
    }

    private async getUpdatedWarehouseOrder(orderId: number) {
        const order = await warehouseOrdersRepository.findOrderById(orderId);
        if (order) return order;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia magazynowego.');
    }

    private async ensureWarehouseOrderCanUsePallets(orderId: number): Promise<WarehousePalletContext> {
        const order = await palletsRepository.findWarehouseContext(orderId);

        if (!order) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia magazynowego.');
        }

        if (!warehouseOrderUsesPallets(order.orderType)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Palety są dostępne tylko dla standardowych zamówień magazynowych.');
        }

        return order;
    }

    private ensureWarehouseOrderReadyForTransportWeights(order: WarehousePalletContext): void {
        if (order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Wagi transportowe można zapisać dopiero po etapie produkcji braków.',
        );
    }

    private async ensureWarehouseOrderAllowsItemPalletAssignment(orderId: number): Promise<WarehousePalletContext> {
        const order = await this.ensureWarehouseOrderCanUsePallets(orderId);
        if ([warehouseOrderStatusCodes.collecting, warehouseOrderStatusCodes.inProductionShortages]
            .includes(order.workflowStatus.code as never)) {
            return order;
        }

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Pozycje można przypisywać do palet wyłącznie podczas zbierania lub produkcji braków.',
        );
    }

    private ensureWarehousePalletManagementAllowed(order: WarehousePalletContext): void {
        if ([
            warehouseOrderStatusCodes.collecting,
            warehouseOrderStatusCodes.inProductionShortages,
        ].includes(order.workflowStatus.code as never)) {
            return;
        }

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Palety można edytować wyłącznie podczas zbierania lub produkcji braków.',
        );
    }

    /** Wymaga wagi dla każdej istniejącej palety i odrzuca deklaracje dotyczące palet spoza zamówienia. */
    private async ensurePalletWeightsMatchOrder(
        orderId: number,
        weights: Array<{ palletId: number }>,
    ): Promise<void> {
        const pallets = await palletsRepository.findPalletsForWarehouseOrder(orderId);
        const weightIds = new Set(weights.map((weight) => weight.palletId));
        const palletIds = new Set(pallets.map((pallet) => pallet.id));
        const missingWeights = pallets.filter((pallet) => (
            !weightIds.has(pallet.id)
        ));
        const unknownWeights = weights.filter((weight) => (
            !palletIds.has(weight.palletId)
        ));

        if (missingWeights.length === 0 && unknownWeights.length === 0) return;

        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wagi muszą odpowiadać istniejącym paletom.');
    }

    private async ensurePalletExists(orderId: number, palletId: number): Promise<PalletWithDetails> {
        await this.ensureWarehouseOrderCanUsePallets(orderId);
        const pallet = await palletsRepository.findPalletForWarehouseOrder(orderId, palletId);

        if (pallet) return pallet;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Paleta nie istnieje.');
    }

    private async ensureWarehouseItemExists(orderId: number, itemId: number) {
        const item = await palletsRepository.findWarehouseItem(orderId, itemId);
        if (item) return item;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pozycji zamówienia magazynowego.');
    }

    private ensurePalletUnlocked(status: WorkflowStatus): void {
        if (status.code === palletStatusCodes.inProgress) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta jest już zgłoszona i nie można jej edytować.');
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await palletsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status palety nie istnieje.');
    }

    private async ensureWarehouseItemStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await palletsRepository.findWarehouseItemStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status pozycji magazynowej nie istnieje.');
    }

    private async ensureWarehouseOrderStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await palletsRepository.findWarehouseOrderStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status zamówienia magazynowego nie istnieje.');
    }
}
