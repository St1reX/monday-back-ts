import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { orderStatusCodes } from '../../orders/constants/orders.const.js';
import { warehouseOrderStatusCodes } from '../../warehouse/constants/warehouse.const.js';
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
} from '../sockets/orderPalletSockets.js';
import type {
    AssignOrderItemPalletRequest,
    AssignOrderPalletItemsRequest,
    CreatePalletRequest,
    ImportOrderPalletRequest,
    PatchPalletRequest,
    PatchPalletStatusRequest,
} from '../types/requests/pallets.request.types.js';
import type { PalletReadyErrorDetails, PalletResponse } from '../types/responses/pallets.response.types.js';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';

const palletsRepository = new PalletsRepository();

export class OrderPalletsService {
    async getPallets(orderId: number): Promise<PalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        const pallets = await palletsRepository.findPalletsForOrder(order);

        return pallets.map(toPalletResponse);
    }

    async getImportablePallets(orderId: number): Promise<PalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const pallets = await palletsRepository.findImportablePalletsForOrder(order);

        return pallets.map(toPalletResponse);
    }

    async addPallet(
        orderId: number,
        input: CreatePalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderPalletManagementAllowed(order);
        await this.ensurePalletNameAvailable(order, input.name);
        const status = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const pallet = await palletsRepository.createOrderPallet(order, input, status.id, user.id);

        broadcastOrderPalletCreated(orderId, pallet.id, toSocketActor(user), sourceClientId);
        this.broadcastWarehousePalletChange(order.sourceWarehouseOrderId, 'department_order_pallet_created', orderId, pallet.id, user, sourceClientId);

        return toPalletResponse(pallet);
    }

    async patchPallet(
        orderId: number,
        palletId: number,
        input: PatchPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (input.name && input.name !== pallet.name) {
            await this.ensurePalletNameAvailable(order, input.name);
        }

        const updatedPallet = await palletsRepository.updatePallet(palletId, input);

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, toSocketActor(user), sourceClientId);
        this.broadcastWarehousePalletChange(order.sourceWarehouseOrderId, 'department_order_pallet_updated', orderId, updatedPallet.id, user, sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    async patchPalletStatus(
        orderId: number,
        palletId: number,
        input: PatchPalletStatusRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        const status = await this.ensureStatusExists(input.status);
        const updatedPallet = await palletsRepository.updatePallet(pallet.id, {
            statusId: status.id,
            ready: status.code !== palletStatusCodes.inProgress,
            readyForTransportAt: status.code === palletStatusCodes.waitingForDriverPickup ? new Date() : null,
            pickedUpAt: status.code === palletStatusCodes.pickedUpByDriver ? new Date() : pallet.pickedUpAt,
            pickedUpById: status.code === palletStatusCodes.pickedUpByDriver ? user.id : pallet.pickedUpById,
            deliveredAt: status.code === palletStatusCodes.deliveredByDriver ? new Date() : pallet.deliveredAt,
            deliveredById: status.code === palletStatusCodes.deliveredByDriver ? user.id : pallet.deliveredById,
            finishedAt: status.code !== palletStatusCodes.inProgress ? new Date() : null,
        });

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, toSocketActor(user), sourceClientId);
        this.broadcastWarehousePalletChange(order.sourceWarehouseOrderId, 'department_order_pallet_updated', orderId, updatedPallet.id, user, sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    async markPalletReady(
        orderId: number,
        palletId: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        this.ensurePalletNotEmpty(pallet);
        this.ensurePalletItemsReady(pallet);

        const status = await this.ensureStatusExists(palletStatusCodes.deliveredByDriver);
        const updatedPallet = await palletsRepository.updatePallet(pallet.id, {
            statusId: status.id,
            ready: true,
            readyForTransportAt: null,
            finishedAt: pallet.finishedAt || new Date(),
        });

        broadcastOrderPalletReady(orderId, updatedPallet.id, toSocketActor(user), sourceClientId);
        this.broadcastWarehousePalletChange(order.sourceWarehouseOrderId, 'department_order_pallet_updated', orderId, updatedPallet.id, user, sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    async setPalletItems(
        orderId: number,
        palletId: number,
        input: AssignOrderPalletItemsRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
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
        this.broadcastWarehousePalletChange(order.sourceWarehouseOrderId, 'department_order_pallet_updated', orderId, palletId, user, sourceClientId);

        return toPalletResponse(updatedPallet);
    }

    async importPallet(
        orderId: number,
        input: ImportOrderPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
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

    async deletePallet(
        orderId: number,
        palletId: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderPalletManagementAllowed(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (pallet.items.length > 0 || pallet.warehouseItems.length > 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można usunąć palety z przypisanymi pozycjami.');
        }

        if (pallet.ownerDepartmentId === order.departmentId && pallet.warehouseOrderId === order.sourceWarehouseOrderId) {
            await palletsRepository.deletePallet(palletId);
        } else {
            await palletsRepository.unassignOrderPallet(orderId, palletId);
        }

        broadcastOrderPalletDeleted(orderId, palletId, toSocketActor(user), sourceClientId);
        this.broadcastWarehousePalletChange(order.sourceWarehouseOrderId, 'department_order_pallet_deleted', orderId, palletId, user, sourceClientId);
    }

    async assignItemPallet(
        orderId: number,
        itemId: number,
        input: AssignOrderItemPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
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

    private async ensurePalletNameAvailable(order: OrderPalletContext, name: string): Promise<void> {
        const existingPallet = await palletsRepository.findPalletByNameForOrder(order, name);
        if (!existingPallet) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta o takiej nazwie już istnieje.');
    }

    private broadcastWarehousePalletChange(
        warehouseOrderId: number | null,
        eventName: string,
        departmentOrderId: number,
        palletId: number,
        user: AppUser,
        sourceClientId?: string,
    ): void {
        if (!warehouseOrderId) return;

        broadcastWarehouseChange({
            eventName,
            warehouseOrderId,
            palletId,
            actor: toSocketActor(user),
            sourceClientId,
            departmentOrderIds: [departmentOrderId],
        });
    }

    private ensurePalletUnlocked(status: WorkflowStatus): void {
        if (status.code === palletStatusCodes.inProgress) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta jest już ukończona i nie można jej edytować.');
    }

    private ensureOrderPalletManagementAllowed(order: OrderPalletContext): void {
        this.ensureOrderMutable(order);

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

    private ensureOrderMutable(order: OrderPalletContext): void {
        if (order.isArchived) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać archiwalnego zamówienia.');
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać zamówienia wysłanego na magazyn.');
        }

    }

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
}
