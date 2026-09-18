import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import {
    getReadyItemStatusCode,
    laserStatusCodes,
    orderItemStatusCodes,
    orderStatusCodes,
} from '../constants/orders.const.js';
import { warehouseItemStatusCodes } from '../../warehouse/constants/warehouse.const.js';
import { toOrderItemResponse } from '../mappers/orderItem.mapper.js';
import { OrderItemsRepository } from '../repository/orderItems.repository.js';
import { ProductsRepository } from '../../products/repository/products.repository.js';
import { broadcastProductModified } from '../../products/sockets/productSockets.ts';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';
import {
    broadcastOrderItemCreated,
    broadcastOrderItemCompleted,
    broadcastOrderItemDeleted,
    broadcastOrderItemUpdated,
} from '../sockets/orderItemSockets.js';
import type {
    CreateOrderItemRequest,
    GetOrderItemStatusesQuery,
    PatchOrderItemLaserStatusRequest,
    PatchOrderItemRequest,
    PatchOrderItemStatusRequest,
} from '../types/requests/orderItems.request.types.js';
import type {
    OrderItemsByOrderResponse,
    OrderItemResponse,
} from '../types/responses/orderItems.response.types.js';

const orderItemsRepository = new OrderItemsRepository();
const productsRepository = new ProductsRepository();

export class OrderItemsService {
    async getItems(orderId: number): Promise<OrderItemResponse[]> {
        await this.ensureOrderExists(orderId);

        const items = await orderItemsRepository.findItems(orderId);

        return items.map(toOrderItemResponse);
    }

    async getItemsByOrderIds(orderIds: number[]): Promise<OrderItemsByOrderResponse> {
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

    async getStatuses(query: GetOrderItemStatusesQuery): Promise<StatusResponse[]> {
        const statuses = await orderItemsRepository.findStatuses(query);

        return statuses.map(toStatusResponse);
    }

    async getLaserStatuses(): Promise<StatusResponse[]> {
        const statuses = await orderItemsRepository.findLaserStatuses();

        return statuses.map(toStatusResponse);
    }

    async addItem(
        orderId: number,
        input: CreateOrderItemRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        await this.ensureProductMatchesOrderDepartment(input.productId, order.departmentId);
        if (input.laserId) {
            await this.ensureLaserExists(input.laserId);
        }
        await this.ensureUserExists(input.assignedToId);

        const status = input.status
            ? await this.ensureStatusExists(input.status, order.departmentId)
            : null;
        const laserStatus = await this.ensureLaserStatusExists(input.laserStatus);
        const isFinished = status ? this.isFinishedStatus(status, order.department.slug) : false;
        const item = await orderItemsRepository.createItem(
            orderId,
            {
                ...input,
                finishedAt: isFinished ? input.finishedAt || new Date() : input.finishedAt,
            },
            status?.id ?? null,
            laserStatus.id,
            isFinished || input.finishedAt ? user.id : null,
        );

        broadcastOrderItemCreated(orderId, item.id, toSocketActor(user), { sourceClientId });

        return toOrderItemResponse(item);
    }

    /**
     * Edytuje pozycję zamówienia i synchronizuje jej etap produkcji z pozycją źródłową magazynu.
     *
     * Preconditions:
     *
     * - Zamówienie jest edytowalne, a wersja pozycji nie została zmieniona przez innego użytkownika.
     *
     * - Produkt, laser, użytkownik i statusy należą do właściwego kontekstu.
     *
     * Side effects:
     *
     * - Aktualizuje pozycję, daty cięcia i ukończenia oraz status źródłowej pozycji magazynowej.
     *
     * - Wysyła sockety dla zamówienia, magazynu i — przy zmianie przypisania — produktu.
     *
     * Touches:
     *
     * - Orders / Warehouse / Products / Sockets.
     *
     * Important:
     *
     * - Przejście do statusu końcowego jest jednorazowe: tylko wtedy emituje zdarzenie ukończenia pozycji.
     */
    async patchItem(
        orderId: number,
        itemId: number,
        input: PatchOrderItemRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const currentItem = await this.ensureItemExists(orderId, itemId);
        this.ensureItemVersion(currentItem.updatedAt, input.expectedUpdatedAt);

        if (input.productId) {
            await this.ensureProductMatchesOrderDepartment(input.productId, order.departmentId);
        }

        if (input.laserId) {
            await this.ensureLaserExists(input.laserId);
        }
        await this.ensureUserExists(input.assignedToId);

        const status = input.status
            ? await this.ensureStatusExists(input.status, order.departmentId)
            : null;
        const laserStatus = input.laserStatus
            ? await this.ensureLaserStatusExists(input.laserStatus)
            : null;
        const workflowData = status
            ? await this.getStatusWorkflowData(status, currentItem, order.department.slug, user.id)
            : input.status === null
              ? { finishedAt: null, finishedById: null }
              : null;
        const laserCutAt = laserStatus?.isTerminal && !currentItem.cutAt ? new Date() : undefined;
        const item = await orderItemsRepository.updateItem(orderId, itemId, {
            ...input,
            statusId: input.status === undefined ? undefined : (status?.id ?? null),
            laserStatusId: laserStatus?.id ?? workflowData?.laserStatusId,
            cutAt: workflowData?.cutAt ?? laserCutAt ?? input.cutAt,
            finishedAt: workflowData ? workflowData.finishedAt : input.finishedAt,
            finishedById: workflowData
                ? workflowData.finishedById
                : input.finishedAt === undefined
                  ? undefined
                  : input.finishedAt
                    ? user.id
                    : null,
        });

        if (input.status !== undefined) {
            await this.syncSourceWarehouseItemStatus(
                item,
                status ? this.isFinishedStatus(status, order.department.slug) : false,
                user.id,
            );
        }

        broadcastOrderItemUpdated(orderId, item.id, toSocketActor(user), { sourceClientId });
        if (status?.isTerminal && !currentItem.workflowStatus?.isTerminal) {
            broadcastOrderItemCompleted(order.department.slug, orderId, item.id, toSocketActor(user), sourceClientId);
            if (item.sourceWarehouseOrderItem?.warehouseOrderId) {
                broadcastWarehouseChange({
                    eventName: 'orders_item_completed',
                    warehouseOrderId: item.sourceWarehouseOrderItem.warehouseOrderId,
                    actor: toSocketActor(user),
                    sourceClientId,
                    departmentOrderIds: [orderId],
                });
            }
        }

        if (input.assignedToId !== undefined) {
            const orderItems = await productsRepository.findOrderItemReferences(item.productId);
            broadcastProductModified({
                productId: item.productId,
                orderItems,
                actor: toSocketActor(user),
                options: { sourceClientId },
            });
        }

        return toOrderItemResponse(item);
    }

    async patchItemStatus(
        orderId: number,
        itemId: number,
        input: PatchOrderItemStatusRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const currentItem = await this.ensureItemExists(orderId, itemId);
        this.ensureItemVersion(currentItem.updatedAt, input.expectedUpdatedAt);
        const status = input.status
            ? await this.ensureStatusExists(input.status, order.departmentId)
            : null;
        const workflowData = status
            ? await this.getStatusWorkflowData(status, currentItem, order.department.slug, user.id)
            : { finishedAt: null, finishedById: null };
        const item = await orderItemsRepository.updateItemStatus(orderId, itemId, {
            statusId: status?.id ?? null,
            ...workflowData,
        });

        await this.syncSourceWarehouseItemStatus(
            item,
            status ? this.isFinishedStatus(status, order.department.slug) : false,
            user.id,
        );

        broadcastOrderItemUpdated(orderId, item.id, toSocketActor(user), { sourceClientId });
        if (status?.isTerminal && !currentItem.workflowStatus?.isTerminal) {
            broadcastOrderItemCompleted(order.department.slug, orderId, item.id, toSocketActor(user), sourceClientId);
            if (item.sourceWarehouseOrderItem?.warehouseOrderId) {
                broadcastWarehouseChange({
                    eventName: 'orders_item_completed',
                    warehouseOrderId: item.sourceWarehouseOrderItem.warehouseOrderId,
                    actor: toSocketActor(user),
                    sourceClientId,
                    departmentOrderIds: [orderId],
                });
            }
        }

        return toOrderItemResponse(item);
    }

    async patchItemLaserStatus(
        orderId: number,
        itemId: number,
        input: PatchOrderItemLaserStatusRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const currentItem = await this.ensureItemExists(orderId, itemId);
        this.ensureItemVersion(currentItem.updatedAt, input.expectedUpdatedAt);
        const laserStatus = await this.ensureLaserStatusExists(input.laserStatus);
        const item = await orderItemsRepository.updateItemLaserStatus(orderId, itemId, {
            laserStatusId: laserStatus.id,
            cutAt: laserStatus.isTerminal && !currentItem.cutAt ? new Date() : undefined,
        });

        broadcastOrderItemUpdated(orderId, item.id, toSocketActor(user), { sourceClientId });

        return toOrderItemResponse(item);
    }

    async deleteItem(
        orderId: number,
        itemId: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const item = await this.ensureItemExists(orderId, itemId);
        const sourceWarehouseItem = item.sourceWarehouseOrderItem;
        if (sourceWarehouseItem) {
            const errorStatus = await orderItemsRepository.findWarehouseItemStatusByCode(
                warehouseItemStatusCodes.error,
            );
            if (!errorStatus) {
                throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status pozycji magazynowej nie istnieje.');
            }
            await orderItemsRepository.markSourceWarehouseItemAsError(sourceWarehouseItem.id, errorStatus.id);
        }
        await orderItemsRepository.deleteItem(orderId, itemId);

        broadcastOrderItemDeleted(orderId, itemId, toSocketActor(user), { sourceClientId });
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

    private async ensureProductMatchesOrderDepartment(
        productId: number,
        departmentId: number,
    ): Promise<void> {
        const product = await orderItemsRepository.findProductById(productId);
        if (!product) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Produkt nie istnieje.');
        }

        if (product.departmentId === departmentId) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Produkt nie należy do działu zamówienia.');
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

    private isFinishedStatus(status: WorkflowStatus, departmentSlug: string): boolean {
        return status.isTerminal || status.code === getReadyItemStatusCode(departmentSlug);
    }

    /**
     * Utrzymuje status pozycji magazynowej zgodny z realizacją jej kopii w dziale.
     *
     * Preconditions:
     *
     * - Pozycja działowa pochodzi z zamówienia magazynowego.
     *
     * Side effects:
     *
     * - Aktualizuje status źródłowej pozycji magazynowej.
     *
     * Important:
     *
     * - Cofnięcie statusu nie może nadpisać pozycji, która została już oznaczona jako gotowa produkcyjnie przez inny proces.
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

    private async getStatusWorkflowData(
        status: WorkflowStatus,
        item: { laserId: number | null; cutAt: Date | null; workflowStatus: WorkflowStatus | null },
        departmentSlug: string,
        userId: number,
    ): Promise<{
        laserStatusId?: number;
        cutAt?: Date;
        finishedAt: Date | null;
        finishedById: number | null;
    }> {
        const statusChanged = status.code !== item.workflowStatus?.code;
        const laserCutStatus =
            item.laserId && !item.cutAt && statusChanged
                ? await this.ensureLaserStatusExists(laserStatusCodes.cut)
                : null;
        const cutAt =
            status.code === orderItemStatusCodes.cut || laserCutStatus ? new Date() : undefined;
        const isFinished = this.isFinishedStatus(status, departmentSlug);

        return {
            laserStatusId: laserCutStatus?.id,
            cutAt,
            finishedAt: isFinished ? new Date() : null,
            finishedById: isFinished ? userId : null,
        };
    }
}
