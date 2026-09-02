import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { orderStatusCodes } from '../../orders/constants/orders.const.js';
import { toPalletResponse } from '../mappers/pallet.mapper.js';
import {
    PalletsRepository,
    type OrderPalletContext,
    type PalletWithDetails,
} from '../repository/pallets.repository.js';
import { palletStatusCodes } from '../constants/pallets.const.js';
import {
    broadcastOrderItemPalletChanged,
    broadcastOrderPalletCreated,
    broadcastOrderPalletDeleted,
    broadcastOrderPalletUpdated,
} from '../sockets/orderPalletSockets.js';
import type {
    AssignOrderItemPalletRequest,
    CreatePalletRequest,
    PatchPalletRequest,
    PatchPalletStatusRequest,
} from '../types/pallets.request.types.js';
import type { PalletResponse } from '../types/pallets.response.types.js';

const palletsRepository = new PalletsRepository();

export class OrderPalletsService {
    async getPallets(orderId: number): Promise<PalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        const pallets = await palletsRepository.findPalletsForOrder(order);

        return pallets.map(toPalletResponse);
    }

    async addPallet(orderId: number, input: CreatePalletRequest, user: AppUser): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        await this.ensurePalletNameAvailable(order, input.name);
        const status = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const pallet = await palletsRepository.createOrderPallet(order, input, status.id, user.id);

        broadcastOrderPalletCreated(orderId, pallet.id, user.id);

        return toPalletResponse(pallet);
    }

    async patchPallet(
        orderId: number,
        palletId: number,
        input: PatchPalletRequest,
        user: AppUser,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (input.name && input.name !== pallet.name) {
            await this.ensurePalletNameAvailable(order, input.name);
        }

        const updatedPallet = await palletsRepository.updatePallet(palletId, input);

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, user.id);

        return toPalletResponse(updatedPallet);
    }

    async patchPalletStatus(
        orderId: number,
        palletId: number,
        input: PatchPalletStatusRequest,
        user: AppUser,
    ): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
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

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, user.id);

        return toPalletResponse(updatedPallet);
    }

    async markPalletReady(orderId: number, palletId: number, user: AppUser): Promise<PalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        this.ensurePalletNotEmpty(pallet);

        const status = await this.ensureStatusExists(palletStatusCodes.waitingForDriverPickup);
        const updatedPallet = await palletsRepository.updatePallet(pallet.id, {
            statusId: status.id,
            ready: true,
            readyForTransportAt: pallet.readyForTransportAt || new Date(),
            finishedAt: pallet.finishedAt || new Date(),
        });

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, user.id);

        return toPalletResponse(updatedPallet);
    }

    async deletePallet(orderId: number, palletId: number, user: AppUser): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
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

        broadcastOrderPalletDeleted(orderId, palletId, user.id);
    }

    async assignItemPallet(
        orderId: number,
        itemId: number,
        input: AssignOrderItemPalletRequest,
        user: AppUser,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        this.ensureOrderMutable(order);
        const item = await palletsRepository.findOrderItem(orderId, itemId);

        if (!item) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Pozycja zamówienia nie istnieje.');
        }

        if (input.palletId) {
            const pallet = await this.ensurePalletExists(order, input.palletId);
            this.ensurePalletUnlocked(pallet.workflowStatus);
        }

        await palletsRepository.assignOrderItemToPallet(orderId, itemId, input.palletId);
        broadcastOrderItemPalletChanged(orderId, itemId, user.id);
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

    private ensurePalletUnlocked(status: WorkflowStatus): void {
        if (status.code === palletStatusCodes.inProgress) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta jest już zgłoszona i nie można jej edytować.');
    }

    private ensureOrderMutable(order: OrderPalletContext): void {
        if (order.isArchived) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać archiwalnego zamówienia.');
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać zamówienia wysłanego na magazyn.');
        }
    }

    private ensurePalletNotEmpty(pallet: PalletWithDetails): void {
        if (pallet.items.length > 0 || pallet.warehouseItems.length > 0) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta jest pusta. Dodaj pozycje przed zgłoszeniem gotowości kierowcy.');
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await palletsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status palety nie istnieje.');
    }
}
