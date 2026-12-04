import { type WorkflowStatus, MachineType } from '@prisma/client';

import { orderSocketEvents } from '../sockets/ordersSocketEvents.const.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { assertDepartmentAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import { laserStatusCodes, orderStatusCodes } from '../constants/orders.const.js';
import { warehouseItemStatusCodes } from '../../warehouse/constants/warehouse.const.js';
import { toOrderItemResponse } from '../mappers/orderItem.mapper.js';
import { OrderItemsRepository } from '../repository/orderItems.repository.js';
import { ProductsRepository } from '../../products/repository/products.repository.js';
import { broadcastProductModified } from '../../products/sockets/productSockets.ts';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';
import {
    broadcastOrderItemCompleted,
    broadcastOrderItemsChanged,
    broadcastOrderItemUpdated,
} from '../sockets/orderItemSockets.js';
import type {
    GetOrderItemStatusesQuery,
    AssignUnassignedOrderItemsMachineRequest,
    PatchOrderItemLaserStatusRequest,
    PatchOrderItemRequest,
    PatchOrderItemStatusRequest,
} from '../types/requests/orderItems.request.types.js';
import type {
    OrderItemsByOrderResponse,
    AssignOrderItemsMachineResponse,
    OrderItemResponse,
} from '../types/responses/orderItems.response.types.js';

const orderItemsRepository = new OrderItemsRepository();
const productsRepository = new ProductsRepository();

export class OrderItemsService {
    /** Zwraca pozycje zamówienia po sprawdzeniu jego istnienia i przypisania użytkownika do działu. */
    async getItems(orderId: number, user: AppUser): Promise<OrderItemResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.read });

        const items = await orderItemsRepository.findItems(orderId);

        return items.map(toOrderItemResponse);
    }

    /**
     * Przypisuje aktywny laser lub gilotynę wyłącznie pozycjom zamówienia bez przypisanej maszyny.
     * Sprawdza dostęp i edytowalność zamówienia; zwraca liczbę zmienionych pozycji i powiadamia ich widok socketem.
     */
    async assignMachineToUnassignedItems(
        orderId: number,
        input: AssignUnassignedOrderItemsMachineRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<AssignOrderItemsMachineResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.write });
        this.ensureOrderMutable(order);
        await this.ensureActiveMachineExists(input.machineId);

        const assignedItems = await orderItemsRepository.assignMachineToUnassignedItems(orderId, input.machineId);
        broadcastOrderItemsChanged(orderId, assignedItems.map((item) => item.id), toSocketActor(user), { sourceClientId });

        return { assignedCount: assignedItems.length };
    }

    /**
     * Zwraca pozycje pogrupowane według unikalnych ID zamówień, z pustymi listami dla zamówień bez pozycji.
     * Wymaga istnienia i dostępu do działu każdego wskazanego zamówienia.
     */
    async getItemsByOrderIds(orderIds: number[], user: AppUser): Promise<OrderItemsByOrderResponse> {
        await Promise.all(orderIds.map(async (orderId) => {
            const order = await this.ensureOrderExists(orderId);
            assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.read });
        }));
        const uniqueOrderIds = [...new Set(orderIds)];
        const items = await orderItemsRepository.findItemsByOrderIds(uniqueOrderIds);
        const groupedItems: OrderItemsByOrderResponse = Object.fromEntries(
            uniqueOrderIds.map((orderId) => [orderId, []]),
        );

        items.forEach((item) => {
            groupedItems[item.orderId] = [
                ...(groupedItems[item.orderId] ?? []),
                toOrderItemResponse(item),
            ];
        });

        return groupedItems;
    }

    /** Zwraca aktywne statusy pozycji zgodnie z filtrem działu, uporządkowane według kolejności i ID. */
    async getStatuses(query: GetOrderItemStatusesQuery): Promise<StatusResponse[]> {
        const statuses = await orderItemsRepository.findStatuses(query);

        return statuses.map(toStatusResponse);
    }

    /** Zwraca aktywne globalne statusy lasera, uporządkowane według kolejności i ID. */
    async getLaserStatuses(): Promise<StatusResponse[]> {
        const statuses = await orderItemsRepository.findLaserStatuses();

        return statuses.map(toStatusResponse);
    }

    /**
     * Edytuje dane produkcyjne pozycji zamówienia i synchronizuje jej etap z pozycją źródłową magazynu.
     *
     * Preconditions:
     *
     * - Zamówienie jest edytowalne; jeśli podano expectedUpdatedAt, pozycja nie może być nowsza od tej wersji.
     *
     * - Wskazany użytkownik istnieje, status jest aktywny i działowy lub globalny, a zmieniana maszyna jest aktywnym laserem lub gilotyną.
     *
     * Side effects:
     *
     * - W jednej transakcji aktualizuje pozycję, jej daty workflow i zmienione ręczne wymiary produktu.
     * - Jeśli przesłano status, osobnym zapisem synchronizuje status źródłowej pozycji magazynowej.
     *
     * - Powiadamia zamówienie; przy wejściu w status końcowy także magazyn, a przy zmianie wymiarów — odbiorców zmian produktu.
     *
     * Touches:
     *
     * - Orders / Warehouse / Products / Sockets.
     *
     * Important:
     *
     * - Zdarzenie ukończenia emituje przy przejściu ze statusu niekońcowego do końcowego, także po wcześniejszym cofnięciu ukończenia.
     */
    async patchItem(
        orderId: number,
        itemId: number,
        input: PatchOrderItemRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.write });
        this.ensureOrderMutable(order);
        const currentItem = await this.ensureItemExists(orderId, itemId);
        this.ensureItemVersion(currentItem.updatedAt, input.expectedUpdatedAt);

        const laserId = input.laserId === undefined ? currentItem.laserId : input.laserId;

        if (input.laserId && input.laserId !== currentItem.laserId) {
            await this.ensureActiveMachineExists(input.laserId);
        }
        await this.ensureUserExists(input.assignedToId);

        const status = input.status
            ? await this.ensureStatusExists(input.status, order.departmentId)
            : null;
        const workflowData = status
            ? await this.getStatusWorkflowData(status, { ...currentItem, laserId }, user.id)
            : input.status === null
              ? { finishedAt: null, finishedById: null }
              : null;
        const productManualDimensionsChanged =
            input.manualDimensions !== undefined && input.manualDimensions !== currentItem.product.manualDimensions;
        const item = await orderItemsRepository.updateItem(orderId, itemId, {
            ...input,
            manualDimensions: productManualDimensionsChanged ? input.manualDimensions : undefined,
            statusId: input.status === undefined ? undefined : (status?.id ?? null),
            laserStatusId: workflowData?.laserStatusId,
            cutAt: workflowData?.cutAt,
            finishedAt: workflowData?.finishedAt,
            finishedById: workflowData
                ? workflowData.finishedById
                : undefined,
        });

        if (input.status !== undefined) {
            await this.syncSourceWarehouseItemStatus(
                item,
                status?.isTerminal ?? false,
                user.id,
            );
        }

        broadcastOrderItemUpdated(orderId, item.id, toSocketActor(user), { sourceClientId });
        if (status?.isTerminal && !currentItem.workflowStatus?.isTerminal) {
            broadcastOrderItemCompleted(order.department.slug, orderId, item.id, toSocketActor(user), sourceClientId);
            if (item.sourceWarehouseOrderItem?.warehouseOrderId) {
                broadcastWarehouseChange({
                    eventName: orderSocketEvents.itemsChanged,
                    warehouseOrderId: item.sourceWarehouseOrderItem.warehouseOrderId,
                    actor: toSocketActor(user),
                    sourceClientId,
                    departmentOrderIds: [orderId],
                });
            }
        }

        if (productManualDimensionsChanged) {
            const [orderItems, shortages] = await Promise.all([
                productsRepository.findOrderItemReferences(item.productId),
                productsRepository.findShortageReferences(item.productId),
            ]);
            broadcastProductModified({
                productId: item.productId,
                orderItems,
                shortages,
                actor: toSocketActor(user),
                options: { sourceClientId },
            });
        }

        return toOrderItemResponse(item);
    }

    /**
     * Zmienia lub usuwa status pozycji po sprawdzeniu dostępu, edytowalności zamówienia i opcjonalnej wersji pozycji.
     * Aktualizuje daty workflow, osobnym zapisem synchronizuje źródłową pozycję magazynową i wysyła socket pozycji.
     * Przy wejściu w status końcowy dodatkowo emituje ukończenie pozycji i zmianę powiązanego magazynu.
     */
    async patchItemStatus(
        orderId: number,
        itemId: number,
        input: PatchOrderItemStatusRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.write });
        this.ensureOrderMutable(order);
        const currentItem = await this.ensureItemExists(orderId, itemId);
        this.ensureItemVersion(currentItem.updatedAt, input.expectedUpdatedAt);
        const status = input.status
            ? await this.ensureStatusExists(input.status, order.departmentId)
            : null;
        const workflowData = status
            ? await this.getStatusWorkflowData(status, currentItem, user.id)
            : { finishedAt: null, finishedById: null };
        const item = await orderItemsRepository.updateItemStatus(orderId, itemId, {
            statusId: status?.id ?? null,
            ...workflowData,
        });

        await this.syncSourceWarehouseItemStatus(
            item,
            status?.isTerminal ?? false,
            user.id,
        );

        broadcastOrderItemUpdated(orderId, item.id, toSocketActor(user), { sourceClientId });
        if (status?.isTerminal && !currentItem.workflowStatus?.isTerminal) {
            broadcastOrderItemCompleted(order.department.slug, orderId, item.id, toSocketActor(user), sourceClientId);
            if (item.sourceWarehouseOrderItem?.warehouseOrderId) {
                broadcastWarehouseChange({
                    eventName: orderSocketEvents.itemsChanged,
                    warehouseOrderId: item.sourceWarehouseOrderItem.warehouseOrderId,
                    actor: toSocketActor(user),
                    sourceClientId,
                    departmentOrderIds: [orderId],
                });
            }
        }

        return toOrderItemResponse(item);
    }

    /**
     * Zmienia status lasera po sprawdzeniu dostępu, edytowalności zamówienia, opcjonalnej wersji i aktywnego lasera pozycji.
     * Status końcowy uzupełnia brakującą datę cięcia; metoda zachowuje już zapisaną datę i wysyła socket pozycji.
     */
    async patchItemLaserStatus(
        orderId: number,
        itemId: number,
        input: PatchOrderItemLaserStatusRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.write });
        this.ensureOrderMutable(order);
        const currentItem = await this.ensureItemExists(orderId, itemId);
        this.ensureItemVersion(currentItem.updatedAt, input.expectedUpdatedAt);
        if (!currentItem.laserId) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Najpierw przypisz aktywny laser.');
        }
        await this.ensureLaserExists(currentItem.laserId);
        const laserStatus = await this.ensureLaserStatusExists(input.laserStatus);
        const item = await orderItemsRepository.updateItemLaserStatus(orderId, itemId, {
            laserStatusId: laserStatus.id,
            cutAt: laserStatus.isTerminal && !currentItem.cutAt ? new Date() : undefined,
        });

        broadcastOrderItemUpdated(orderId, item.id, toSocketActor(user), { sourceClientId });

        return toOrderItemResponse(item);
    }

    /**
     * Utrzymuje status pozycji magazynowej zgodny z realizacją jej kopii w dziale.
     *
     * Preconditions:
     *
     * - Dla pozycji bez źródłowej pozycji magazynowej metoda kończy się bez zmian.
     *
     * Side effects:
     *
     * - Aktualizuje status źródłowej pozycji magazynowej.
     *
     * Important:
     *
     * - Ukończenie ustawia gotowość produkcyjną; cofnięcie zmienia na „w produkcji” tylko pozycję aktualnie gotową produkcyjnie.
     */
    private async syncSourceWarehouseItemStatus(
        item: { sourceWarehouseOrderItem: { id: number } | null },
        isFinished: boolean,
        userId: number,
    ): Promise<void> {
        const sourceItem = item.sourceWarehouseOrderItem;
        if (!sourceItem) return;

        const status = await orderItemsRepository.findWarehouseItemStatusByCode(
            isFinished
                ? warehouseItemStatusCodes.productionReady
                : warehouseItemStatusCodes.inProduction,
        );
        if (!status) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status pozycji magazynowej nie istnieje.');
        }

        await orderItemsRepository.updateSourceWarehouseItemStatus({
            sourceWarehouseOrderItemId: sourceItem.id,
            statusId: status.id,
            onlyWhenProductionReady: !isFinished,
        });
    }

    /**
     * Wyznacza daty i autora ukończenia na podstawie statusu; status niekońcowy czyści dane ukończenia.
     * Status cięcia wymaga aktywnej maszyny i ustawia bieżącą datę cięcia, a dla lasera bez cutAt także status LASER_CUT.
     */
    private async getStatusWorkflowData(
        status: WorkflowStatus,
        item: { laserId: number | null; cutAt: Date | null },
        userId: number,
    ): Promise<{
        laserStatusId?: number;
        cutAt?: Date;
        finishedAt: Date | null;
        finishedById: number | null;
    }> {
        if (status.isCutStatus && !item.laserId) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przed ustawieniem statusu „wycięte” przypisz laser lub gilotynę.');
        }

        const machine = status.isCutStatus && item.laserId
            ? await this.ensureActiveMachineExists(item.laserId)
            : null;
        const laserCutStatus =
            status.isCutStatus && machine?.type === MachineType.LASER && !item.cutAt
                ? await this.ensureLaserStatusExists(laserStatusCodes.cut)
                : null;
        const cutAt =
            status.isCutStatus ? new Date() : undefined;
        const isFinished = status.isTerminal;

        return {
            laserStatusId: laserCutStatus?.id,
            cutAt,
            finishedAt: isFinished ? new Date() : null,
            finishedById: isFinished ? userId : null,
        };
    }

    private async ensureOrderExists(orderId: number): Promise<{
        departmentId: number;
        isArchived: boolean;
        workflowStatus: { code: string } | null;
        department: { slug: string };
    }> {
        const order = await orderItemsRepository.findOrderDepartment(orderId);
        if (order) return order;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
    }

    private ensureOrderMutable(order: {
        isArchived: boolean;
        workflowStatus: { code: string } | null;
    }): void {
        if (order.isArchived) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można zmieniać archiwalnego zamówienia.',
            );
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można zmieniać zamówienia wysłanego na magazyn.',
            );
        }
    }

    private async ensureItemExists(orderId: number, itemId: number) {
        const item = await orderItemsRepository.findItemById(orderId, itemId);
        if (item) return item;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Pozycja zamówienia nie istnieje.');
    }

    /** Odrzuca nieaktualną wersję pozycji tylko wtedy, gdy podano expectedUpdatedAt. */
    private ensureItemVersion(updatedAt: Date, expectedUpdatedAt?: string): void {
        if (!expectedUpdatedAt || updatedAt.getTime() <= new Date(expectedUpdatedAt).getTime())
            return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Pozycja zamówienia została zmieniona przez innego użytkownika.',
            true,
            { updatedAt: updatedAt.toISOString() },
        );
    }

    private async ensureActiveMachineExists(id: number) {
        const machine = await orderItemsRepository.findActiveMachine(id);
        if (machine) return machine;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Aktywny laser lub gilotyna nie istnieje.');
    }

    private async ensureLaserExists(id: number): Promise<void> {
        const exists = await orderItemsRepository.laserExists(id);
        if (exists) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Laser nie istnieje.');
    }

    private async ensureUserExists(id: number | null | undefined): Promise<void> {
        if (!id) return;

        const exists = await orderItemsRepository.userExists(id);
        if (exists) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Użytkownik nie istnieje.');
    }

    private async ensureStatusExists(code: string, departmentId: number): Promise<WorkflowStatus> {
        const status = await orderItemsRepository.findStatusByCode(code, departmentId);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status pozycji zamówienia nie istnieje.');
    }

    private async ensureLaserStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await orderItemsRepository.findLaserStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status lasera nie istnieje.');
    }
}
