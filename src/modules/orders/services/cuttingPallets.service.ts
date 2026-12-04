import { type WorkflowStatus, MachineType } from '@prisma/client';

import { orderSocketEvents } from '../sockets/ordersSocketEvents.const.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { assertDepartmentAccess } from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { orderStatusCodes } from '../constants/orders.const.js';
import { toCuttingPalletResponse } from '../mappers/cuttingPallet.mapper.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import {
    CuttingPalletsRepository,
    type CuttingPalletOrderContext,
    type CuttingPalletWithDetails,
} from '../repository/cuttingPallets.repository.js';
import { broadcastOrderItemUpdated } from '../sockets/orderItemSockets.js';
import { broadcastCuttingPalletChanged } from '../sockets/cuttingPalletSockets.js';
import type {
    AssignCuttingPalletItemRequest,
    CreateCuttingPalletRequest,
} from '../types/requests/cuttingPallets.request.types.js';
import type {
    CuttingPalletItemUpdateResponse,
    CuttingPalletResponse,
} from '../types/responses/cuttingPallets.response.types.js';

const cuttingPalletsRepository = new CuttingPalletsRepository();

export class CuttingPalletsService {
    /** Zwraca palety cięcia z pozycjami po sprawdzeniu dostępu do działu zamówienia, według kolejności i ID. */
    async getPallets(orderId: number, user: AppUser): Promise<CuttingPalletResponse[]> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.read });
        const pallets = await cuttingPalletsRepository.findPallets(orderId);

        return pallets.map(toCuttingPalletResponse);
    }

    /**
     * Tworzy paletę cięcia z kolejnym numerem w nazwie i na końcu listy, po sprawdzeniu dostępu i edytowalności zamówienia.
     * Po zapisie powiadamia widok palet cięcia socketem.
     */
    async createPallet(
        orderId: number,
        input: CreateCuttingPalletRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<CuttingPalletResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.write });
        this.ensureOrderMutable(order);

        const pallet = await cuttingPalletsRepository.createPallet(order, input);
        broadcastCuttingPalletChanged(orderSocketEvents.cuttingPalletsChanged, orderId, pallet.id, toSocketActor(user), sourceClientId);

        return toCuttingPalletResponse(pallet);
    }

    /** Trwale usuwa pustą paletę cięcia po sprawdzeniu dostępu i edytowalności zamówienia; wysyła socket zmiany palet. */
    async deletePallet(
        orderId: number,
        cuttingPalletId: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<void> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.manage });
        this.ensureOrderMutable(order);
        const pallet = await this.ensurePalletExists(orderId, cuttingPalletId);

        if (pallet.items.length > 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można usunąć palety cięcia z przypisanymi pozycjami.');
        }

        await cuttingPalletsRepository.deletePallet(cuttingPalletId);
        broadcastCuttingPalletChanged(orderSocketEvents.cuttingPalletsChanged, orderId, cuttingPalletId, toSocketActor(user), sourceClientId);
    }

    /**
     * Przypisuje, przenosi lub odpina pozycję od palety cięcia tego zamówienia; przypisanie wymaga aktywnego lasera lub gilotyny.
     * Sprawdza dostęp, edytowalność i opcjonalną wersję pozycji; pierwsze przypisanie ustawia status cięcia i uzupełnia datę cięcia.
     * Odpięcie przywraca poprzedni aktywny status lub null tylko wtedy, gdy bieżący status nadal odpowiada nadanemu przy przypisaniu.
     * Zachowuje datę cięcia i status lasera przy odpięciu; powiadamia socketami zmienione palety oraz pozycję przy zmianie jej statusu.
     */
    async assignItem(
        orderId: number,
        itemId: number,
        input: AssignCuttingPalletItemRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<CuttingPalletItemUpdateResponse> {
        const order = await this.ensureOrderExists(orderId);
        assertDepartmentAccess(user, { department: order.department.slug, level: accessLevels.write });
        this.ensureOrderMutable(order);
        const item = await cuttingPalletsRepository.findOrderItem(orderId, itemId);

        if (!item) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Pozycja zamówienia nie istnieje.');
        }
        this.ensureItemVersion(item.updatedAt, input.expectedUpdatedAt);

        if (input.cuttingPalletId) {
            if (!item.laserId || !item.laser?.active || (item.laser.type !== MachineType.LASER && item.laser.type !== MachineType.GUILLOTINE)) {
                throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Przed przypisaniem pozycji do palety cięcia przypisz aktywny laser lub gilotynę.');
            }
            await this.ensurePalletExists(orderId, input.cuttingPalletId);
        }

        const existingAssignment = await cuttingPalletsRepository.findItemAssignment(orderId, itemId);
        const appliedStatus = input.cuttingPalletId && !existingAssignment
            ? await this.ensureCuttingStatus(order)
            : null;
        const laserCutStatus = appliedStatus && item.laser?.type === MachineType.LASER && !item.cutAt
            ? await cuttingPalletsRepository.findLaserCutStatus()
            : null;
        if (appliedStatus && item.laser?.type === MachineType.LASER && !item.cutAt && !laserCutStatus) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje aktywnego statusu „wycięte” dla lasera.');
        }
        const result = await cuttingPalletsRepository.assignItem({
            orderId,
            itemId,
            departmentId: order.departmentId,
            cuttingPalletId: input.cuttingPalletId,
            previousStatus: item.workflowStatus?.code ?? null,
            appliedStatus: appliedStatus?.code ?? null,
            appliedStatusId: appliedStatus?.id ?? null,
            laserStatusId: laserCutStatus?.id,
            cutAt: appliedStatus && !item.cutAt ? new Date() : undefined,
        });

        if (result.statusChanged) {
            broadcastOrderItemUpdated(orderId, itemId, toSocketActor(user), { sourceClientId });
        }
        result.affectedPalletIds.forEach((palletId) => {
            broadcastCuttingPalletChanged(orderSocketEvents.cuttingPalletsChanged, orderId, palletId, toSocketActor(user), sourceClientId);
        });

        const updatedItem = await cuttingPalletsRepository.findOrderItemState(orderId, itemId);
        if (!updatedItem) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Pozycja zamówienia nie istnieje.');
        }

        return {
            id: itemId,
            updatedAt: updatedItem.updatedAt.toISOString(),
            status: updatedItem.workflowStatus ? toStatusResponse(updatedItem.workflowStatus) : null,
        };
    }

    private async ensureOrderExists(orderId: number): Promise<CuttingPalletOrderContext> {
        const order = await cuttingPalletsRepository.findOrderContext(orderId);
        if (!order) throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');

        return order;
    }

    private async ensurePalletExists(orderId: number, cuttingPalletId: number): Promise<CuttingPalletWithDetails> {
        const pallet = await cuttingPalletsRepository.findPallet(orderId, cuttingPalletId);
        if (pallet) return pallet;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Paleta cięcia nie istnieje.');
    }

    private async ensureCuttingStatus(order: CuttingPalletOrderContext): Promise<WorkflowStatus> {
        const status = await cuttingPalletsRepository.findCutStatus(order.departmentId);
        if (status) return status;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Dział nie ma aktywnego statusu „wycięte”.');
    }

    private ensureOrderMutable(order: CuttingPalletOrderContext): void {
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
}
