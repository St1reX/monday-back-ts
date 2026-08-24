import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { palletStatusCodes } from '../constants/orders.const.js';
import { toOrderPalletResponse } from '../mappers/orderPallet.mapper.js';
import {
    OrderPalletsRepository,
    type OrderPalletScope,
} from '../repository/orderPallets.repository.js';
import {
    broadcastOrderItemPalletChanged,
    broadcastOrderPalletCreated,
    broadcastOrderPalletDeleted,
    broadcastOrderPalletUpdated,
} from '../sockets/orderPalletSockets.js';
import type {
    AssignOrderItemPalletRequest,
    CreateOrderPalletRequest,
    PatchOrderPalletRequest,
    PatchOrderPalletStatusRequest,
} from '../types/orderPallets.request.types.js';
import type { OrderPalletResponse } from '../types/orderPallets.response.types.js';

const orderPalletsRepository = new OrderPalletsRepository();

export class OrderPalletsService {
    async getPallets(orderId: number): Promise<OrderPalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        const pallets = await orderPalletsRepository.findPallets(order);

        return pallets.map(toOrderPalletResponse);
    }

    async addPallet(orderId: number, input: CreateOrderPalletRequest, user: AppUser): Promise<OrderPalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        await this.ensurePalletNameAvailable(order, input.name);

        const status = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const pallet = await orderPalletsRepository.createPallet(order, input, status.id, user.id);

        broadcastOrderPalletCreated(orderId, pallet.id, user.id);

        return toOrderPalletResponse(pallet);
    }

    async patchPallet(
        orderId: number,
        palletId: number,
        input: PatchOrderPalletRequest,
        user: AppUser,
    ): Promise<OrderPalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (input.name && input.name !== pallet.name) {
            await this.ensurePalletNameAvailable(order, input.name);
        }

        const updatedPallet = await orderPalletsRepository.updatePallet(palletId, input);

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, user.id);

        return toOrderPalletResponse(updatedPallet);
    }

    async patchPalletStatus(
        orderId: number,
        palletId: number,
        input: PatchOrderPalletStatusRequest,
        user: AppUser,
    ): Promise<OrderPalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        const pallet = await this.ensurePalletExists(order, palletId);
        const status = await this.ensureStatusExists(input.status);
        const updatedPallet = await orderPalletsRepository.updatePallet(pallet.id, {
            statusId: status.id,
            ready: this.isPalletReadyStatus(status),
            readyForTransportAt: status.code === palletStatusCodes.waitingForDriverPickup ? new Date() : null,
            finishedAt: this.isPalletReadyStatus(status) ? new Date() : null,
        });

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, user.id);

        return toOrderPalletResponse(updatedPallet);
    }

    async markPalletReady(orderId: number, palletId: number, user: AppUser): Promise<OrderPalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        const pallet = await this.ensurePalletExists(order, palletId);
        const status = await this.ensureStatusExists(palletStatusCodes.waitingForDriverPickup);
        const updatedPallet = await orderPalletsRepository.updatePallet(pallet.id, {
            statusId: status.id,
            ready: true,
            readyForTransportAt: pallet.readyForTransportAt || new Date(),
            finishedAt: pallet.finishedAt || new Date(),
        });

        broadcastOrderPalletUpdated(orderId, updatedPallet.id, user.id);

        return toOrderPalletResponse(updatedPallet);
    }

    async deletePallet(orderId: number, palletId: number, user: AppUser): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        const pallet = await this.ensurePalletExists(order, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        const ownPallet = await orderPalletsRepository.findOwnPalletById(order, palletId);
        if (ownPallet) {
            await orderPalletsRepository.deleteOwnPallet(palletId);
        } else {
            await orderPalletsRepository.unassignPallet(orderId, palletId);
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
        const itemExists = await orderPalletsRepository.itemExists(orderId, itemId);
        if (!itemExists) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Pozycja zamówienia nie istnieje.',
            );
        }

        if (input.palletId) {
            const pallet = await this.ensurePalletExists(order, input.palletId);
            this.ensurePalletUnlocked(pallet.workflowStatus);
        }

        await orderPalletsRepository.assignItemToPallet(orderId, itemId, input.palletId);
        broadcastOrderItemPalletChanged(orderId, itemId, user.id);
    }

    private async ensureOrderExists(orderId: number) {
        const order = await orderPalletsRepository.findOrderScope(orderId);
        if (order) return order;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Zamówienie nie istnieje.',
        );
    }

    private async ensurePalletExists(order: OrderPalletScope, palletId: number) {
        const pallet = await orderPalletsRepository.findPalletById(order, palletId);
        if (pallet) return pallet;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Paleta nie istnieje.',
        );
    }

    private async ensurePalletNameAvailable(
        order: OrderPalletScope,
        name: string,
    ): Promise<void> {
        const existingPallet = await orderPalletsRepository.findPalletByName(order, name);
        if (!existingPallet) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Paleta o takiej nazwie już istnieje.',
        );
    }

    private ensurePalletUnlocked(status: WorkflowStatus): void {
        if (status.code === palletStatusCodes.inProgress) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Paleta jest już zgłoszona i nie można jej edytować.',
        );
    }

    private isPalletReadyStatus(status: WorkflowStatus): boolean {
        return status.code !== palletStatusCodes.inProgress;
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await orderPalletsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status palety nie istnieje.',
        );
    }
}
