import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import {
    warehouseItemStatusCodes,
    warehouseOrderStatusCodes,
    warehouseOrderTypes,
} from '../../warehouse/constants/warehouse.const.js';
import { toWarehouseOrderResponse } from '../../warehouse/mappers/warehouseOrder.mapper.js';
import { WarehouseOrdersRepository } from '../../warehouse/repository/warehouseOrders.repository.js';
import { toPalletItemResponse, toPalletResponse } from '../mappers/pallet.mapper.js';
import {
    PalletsRepository,
    type PalletWithDetails,
    type WarehousePalletContext,
} from '../repository/pallets.repository.js';
import { palletItemSourceTypes, palletStatusCodes } from '../constants/pallets.const.js';
import { broadcastWarehousePalletChanged } from '../sockets/warehousePalletSockets.js';
import type {
    AddWarehousePalletItemRequest,
    CreatePalletRequest,
    FinalizeWarehouseNoPalletsTransportRequest,
    FinalizeWarehousePalletsTransportRequest,
    PatchPalletRequest,
    PatchPalletStatusRequest,
} from '../types/pallets.request.types.js';
import type { DeletePalletResponse, PalletItemResponse, PalletResponse } from '../types/pallets.response.types.js';

const palletsRepository = new PalletsRepository();
const warehouseOrdersRepository = new WarehouseOrdersRepository();

export class WarehousePalletsService {
    async getPallets(orderId: number): Promise<PalletResponse[]> {
        await this.ensureWarehouseOrderCanUsePallets(orderId);
        const pallets = await palletsRepository.findPalletsForWarehouseOrder(orderId);

        return pallets.map(toPalletResponse);
    }

    async getPallet(orderId: number, palletId: number): Promise<PalletResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);

        return toPalletResponse(pallet);
    }

    async addPallet(orderId: number, input: CreatePalletRequest, user: AppUser | null): Promise<PalletResponse> {
        await this.ensureWarehouseOrderCanUsePallets(orderId);
        await this.ensurePalletNameAvailable(orderId, input.name);
        const status = await this.ensureStatusExists(palletStatusCodes.inProgress);
        const pallet = await palletsRepository.createWarehousePallet(orderId, input, status.id, user?.id ?? null);

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toPalletResponse(pallet);
    }

    async patchPallet(
        orderId: number,
        palletId: number,
        input: PatchPalletRequest,
        user: AppUser | null,
    ): Promise<PalletResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (input.name && input.name !== pallet.name) {
            await this.ensurePalletNameAvailable(orderId, input.name);
        }

        const updatedPallet = await palletsRepository.updatePallet(palletId, input);

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toPalletResponse(updatedPallet);
    }

    async patchPalletStatus(
        orderId: number,
        palletId: number,
        input: PatchPalletStatusRequest,
        user: AppUser | null,
    ): Promise<PalletResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);
        const status = await this.ensureStatusExists(input.status);
        const updatedPallet = await palletsRepository.updatePallet(palletId, {
            statusId: status.id,
            ready: status.code !== palletStatusCodes.inProgress,
            readyForTransportAt: status.code === palletStatusCodes.waitingForDriverPickup ? new Date() : pallet.readyForTransportAt,
            pickedUpAt: status.code === palletStatusCodes.pickedUpByDriver ? new Date() : pallet.pickedUpAt,
            pickedUpById: status.code === palletStatusCodes.pickedUpByDriver ? user?.id ?? null : pallet.pickedUpById,
            deliveredAt: status.code === palletStatusCodes.deliveredByDriver ? new Date() : pallet.deliveredAt,
            deliveredById: status.code === palletStatusCodes.deliveredByDriver ? user?.id ?? null : pallet.deliveredById,
            finishedAt: status.code !== palletStatusCodes.inProgress ? new Date() : null,
        });

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toPalletResponse(updatedPallet);
    }

    async deletePallet(orderId: number, palletId: number, user: AppUser | null): Promise<DeletePalletResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        if (pallet.items.length > 0 || pallet.warehouseItems.length > 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można usunąć palety z przypisanymi pozycjami.');
        }

        await palletsRepository.deletePallet(palletId);
        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return { message: 'Paleta została usunięta.' };
    }

    async addItem(
        orderId: number,
        palletId: number,
        input: AddWarehousePalletItemRequest,
        user: AppUser | null,
    ): Promise<PalletItemResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        await this.ensureWarehouseItemExists(orderId, input.itemId);
        const collectedStatus = await this.ensureWarehouseItemStatusExists(warehouseItemStatusCodes.collected);
        const item = await palletsRepository.addWarehouseItemToPallet({
            itemId: input.itemId,
            palletId,
            collectedStatusId: collectedStatus.id,
        });

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toPalletItemResponse(item, palletItemSourceTypes.warehouse);
    }

    async removeItem(
        orderId: number,
        palletId: number,
        itemId: number,
        user: AppUser | null,
    ): Promise<PalletItemResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);
        const item = await this.ensureWarehouseItemExists(orderId, itemId);

        if (item.palletId !== palletId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Ta pozycja nie jest przypisana do wskazanej palety.');
        }

        const notCollectedStatus = await this.ensureWarehouseItemStatusExists(warehouseItemStatusCodes.notCollected);
        const updatedItem = await palletsRepository.removeWarehouseItemFromPallet({
            itemId,
            notCollectedStatusId: notCollectedStatus.id,
        });

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toPalletItemResponse(updatedItem, palletItemSourceTypes.warehouse);
    }

    async assignPalletToDepartmentOrder(
        orderId: number,
        palletId: number,
        departmentOrderId: number,
        user: AppUser | null,
    ): Promise<PalletResponse> {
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

        await palletsRepository.assignPalletToOrder(departmentOrderId, palletId, user.id);
        const updatedPallet = await this.ensurePalletExists(orderId, palletId);
        broadcastWarehousePalletChanged(orderId, user.id);

        return toPalletResponse(updatedPallet);
    }

    async removePalletDepartmentOrderAssignment(
        orderId: number,
        palletId: number,
        departmentOrderId: number,
        user: AppUser | null,
    ): Promise<PalletResponse> {
        const pallet = await this.ensurePalletExists(orderId, palletId);
        this.ensurePalletUnlocked(pallet.workflowStatus);

        const belongsToWarehouseOrder = await palletsRepository.warehouseOrderHasDepartmentOrder(
            orderId,
            departmentOrderId,
        );
        if (!belongsToWarehouseOrder) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia działowego tego zamówienia magazynowego.');
        }

        await palletsRepository.unassignOrderPallet(departmentOrderId, palletId);
        const updatedPallet = await this.ensurePalletExists(orderId, palletId);
        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toPalletResponse(updatedPallet);
    }

    async finalizePalletsTransport(
        orderId: number,
        input: FinalizeWarehousePalletsTransportRequest,
        user: AppUser | null,
    ) {
        const order = await this.ensureWarehouseOrderCanUsePallets(orderId);

        if (order.noPallets) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'To zamówienie jest w trybie bez palet.');
        }

        this.ensureWarehouseOrderReadyForTransportWeights(order);
        await this.ensurePalletWeightsMatchOrder(orderId, input.pallets);
        const deliveredStatus = await this.ensureStatusExists(palletStatusCodes.deliveredByDriver);
        const waitingForTransportStatus = await this.ensureWarehouseOrderStatusExists(warehouseOrderStatusCodes.waitingForTransport);
        await palletsRepository.finalizeWarehousePalletsTransport({
            orderId,
            weights: input.pallets,
            deliveredStatusId: deliveredStatus.id,
            waitingForTransportStatusId: waitingForTransportStatus.id,
        });

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toWarehouseOrderResponse(await this.getUpdatedWarehouseOrder(orderId), true);
    }

    async finalizeNoPalletsTransport(
        orderId: number,
        input: FinalizeWarehouseNoPalletsTransportRequest,
        user: AppUser | null,
    ) {
        const order = await this.ensureWarehouseOrderCanUsePallets(orderId);

        if (!order.noPallets) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'To zamówienie nie jest w trybie bez palet.');
        }

        this.ensureWarehouseOrderReadyForTransportWeights(order);
        const deliveredStatus = await this.ensureStatusExists(palletStatusCodes.deliveredByDriver);
        const waitingForTransportStatus = await this.ensureWarehouseOrderStatusExists(warehouseOrderStatusCodes.waitingForTransport);
        await palletsRepository.finalizeWarehouseNoPalletsTransport({
            orderId,
            weights: input.pallets.map((pallet) => pallet.manualWeightKg),
            deliveredStatusId: deliveredStatus.id,
            waitingForTransportStatusId: waitingForTransportStatus.id,
        });

        broadcastWarehousePalletChanged(orderId, user?.id ?? null);

        return toWarehouseOrderResponse(await this.getUpdatedWarehouseOrder(orderId), true);
    }

    private async ensureWarehouseOrderCanUsePallets(orderId: number): Promise<WarehousePalletContext> {
        const order = await palletsRepository.findWarehouseContext(orderId);

        if (!order) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia magazynowego.');
        }

        if (order.orderType === warehouseOrderTypes.small) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Małe zamówienia magazynowe używają paczek, nie palet.');
        }

        return order;
    }

    private async getUpdatedWarehouseOrder(orderId: number) {
        const order = await warehouseOrdersRepository.findOrderById(orderId);
        if (order) return order;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia magazynowego.');
    }

    private ensureWarehouseOrderReadyForTransportWeights(order: WarehousePalletContext): void {
        if (order.workflowStatus.code === warehouseOrderStatusCodes.inProductionShortages) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Wagi transportowe można zapisać dopiero po etapie produkcji braków.',
        );
    }

    private async ensurePalletWeightsMatchOrder(
        orderId: number,
        weights: Array<{ palletId?: number; palletName?: string }>,
    ): Promise<void> {
        const pallets = await palletsRepository.findPalletsForWarehouseOrder(orderId);
        const weightKeys = new Set(weights.map((weight) => (
            weight.palletId ? `id:${weight.palletId}` : `name:${weight.palletName!.toLowerCase()}`
        )));
        const palletKeys = new Set(pallets.map((pallet) => `id:${pallet.id}`));
        const palletNameKeys = new Set(pallets.map((pallet) => `name:${pallet.name.toLowerCase()}`));
        const missingWeights = pallets.filter((pallet) => (
            !weightKeys.has(`id:${pallet.id}`) && !weightKeys.has(`name:${pallet.name.toLowerCase()}`)
        ));
        const unknownWeights = weights.filter((weight) => (
            weight.palletId
                ? !palletKeys.has(`id:${weight.palletId}`)
                : !palletNameKeys.has(`name:${weight.palletName!.toLowerCase()}`)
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

    private async ensurePalletNameAvailable(orderId: number, name: string): Promise<void> {
        const existingPallet = await palletsRepository.findPalletByNameForWarehouseOrder(orderId, name);
        if (!existingPallet) return;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Paleta o takiej nazwie już istnieje.');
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
