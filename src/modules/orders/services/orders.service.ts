import type { Prisma, WorkflowStatus } from '@prisma/client';
import path from 'node:path';

import { driverTransportSocketEvents } from '../../drivers/sockets/driversSocketEvents.const.js';
import { orderSocketEvents } from '../sockets/ordersSocketEvents.const.js';
import { env, frontendUrl } from '../../../config/env.js';
import { appLogger } from '../../../config/logger/appLogger.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { broadcastDriverTransportChange } from '../../drivers/sockets/driversSockets.js';
import { DriverTriggersRepository } from '../../drivers/repository/driverTriggers.repository.js';
import { DriverAutomationService } from '../../drivers/services/driverAutomation.service.js';
import { palletStatusCodes } from '../../pallets/constants/pallets.const.js';
import { lockWarehouseOrder } from '../../warehouse/repository/warehouseOrder.lock.js';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';
import { EmailService } from '../../email/services/email.service.js';
import {
    assertDepartmentAccess,
    getAccessibleDepartmentSlugs,
} from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import { orderStatusCodes } from '../constants/orders.const.js';
import {
    warehouseItemStatusCodes,
    warehouseOrderUsesPallets,
} from '../../warehouse/constants/warehouse.const.js';
import { toOrderResponse, toReadyForWarehouseErrorMessage } from '../mappers/order.mapper.js';
import { OrdersRepository } from '../repository/orders.repository.js';
import { broadcastOrderUpdated, broadcastOrderReadyForWarehouse } from '../sockets/orderSockets.js';
import type {
    GetOrdersQuery,
    PatchOrderMenuRequest,
} from '../types/requests/orders.request.types.js';
import type {
    OrderResponse,
    ReadyForWarehouseErrorDetails,
} from '../types/responses/orders.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import { getProductFilesArchive } from '../../products/uploads/products.upload.js';

const ordersRepository = new OrdersRepository();
const driverTriggersRepository = new DriverTriggersRepository();
const driverAutomationService = new DriverAutomationService();
const emailService = new EmailService();

export class OrdersService {
    /** Zwraca zamówienia z działów dostępnych użytkownikowi według filtrów zapytania, od najnowszych. */
    async getOrders(query: GetOrdersQuery, user: AppUser): Promise<OrderResponse[]> {
        const orders = await ordersRepository.findOrders(query, getAccessibleDepartmentSlugs(user));

        return orders.map(toOrderResponse);
    }

    /** Zwraca zamówienie po sprawdzeniu jego istnienia i przypisania użytkownika do właściwego działu. */
    async getOrder(id: number, user: AppUser): Promise<OrderResponse> {
        const order = await this.ensureOrderExists(id);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.read,
        });

        return toOrderResponse(order);
    }

    /**
     * Przygotowuje nazwę ZIP-a i listę istniejących plików produktów zamówienia po sprawdzeniu dostępu do działu.
     * Pomija powtórzone ścieżki i zwraca null przy braku plików; samo archiwum tworzy kod wywołujący.
     */
    async getOrderProductFilesArchive(
        id: number,
        user: AppUser,
    ): Promise<{
        archiveName: string;
        files: Array<{ filePath: string; archiveName: string }>;
    } | null> {
        const order = await ordersRepository.findOrderProductFilesArchive(id);
        if (!order) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
        }

        const orderAccess = await this.ensureOrderExists(id);
        assertDepartmentAccess(user, {
            department: orderAccess.department.slug,
            level: accessLevels.read,
        });

        const files: Array<{ filePath: string; archiveName: string }> = [];
        const addedFilePaths = new Set<string>();

        for (const item of order.items) {
            const productFiles = await getProductFilesArchive(item.product);
            for (const file of productFiles) {
                if (addedFilePaths.has(file.filePath)) continue;

                addedFilePaths.add(file.filePath);
                files.push(file);
            }
        }

        if (!files.length) return null;

        const safeOrderName =
            path.basename(order.name || `zamowienie-${id}`).replace(/[^a-zA-Z0-9._-]/g, '_') ||
            `zamowienie-${id}`;

        return {
            archiveName: `${safeOrderName}.zip`,
            files,
        };
    }

    /** Zwraca aktywne globalne statusy zamówień działowych, uporządkowane według kolejności i ID. */
    async getStatuses(): Promise<StatusResponse[]> {
        const statuses = await ordersRepository.findStatuses();

        return statuses.map(toStatusResponse);
    }

    /**
     * Zmienia termin realizacji lub notatki po sprawdzeniu dostępu do działu.
     * Blokuje edycję zamówień archiwalnych i wysłanych na magazyn; po zapisie wysyła socket aktualizacji zamówienia.
     */
    async patchOrderFromMenu(
        id: number,
        input: PatchOrderMenuRequest,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderResponse> {
        const currentOrder = await this.ensureOrderExists(id);
        this.ensureOrderMutable(currentOrder);

        assertDepartmentAccess(user, {
            department: currentOrder.department.slug,
            level: accessLevels.write,
        });

        const order = await ordersRepository.updateOrderMetadata(id, input);

        broadcastOrderUpdated(order.department.slug, order.id, toSocketActor(user), sourceClientId);

        return toOrderResponse(order);
    }

    /**
     * Trwale usuwa zamówienie po sprawdzeniu dostępu do działu, blokując zamówienia archiwalne i wysłane na magazyn.
     * W transakcji zwalnia rezerwacje bufora magazynowego i usuwa zamówienie, blokując wcześniej źródłowe zamówienie magazynowe.
     */
    async deleteOrderPermanently(id: number, user: AppUser): Promise<void> {
        const order = await this.ensureOrderExists(id);
        this.ensureOrderMutable(order);

        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.manage,
        });

        await ordersRepository.deleteOrderPermanently(id);
    }

    /**
     * Przekazuje kompletne zamówienie działowe do realizacji przez magazyn.
     *
     * Preconditions:
     *
     * - Zamówienie nie jest archiwalne ani wcześniej wysłane na magazyn.
     *
     * - Przy `noContainers` każda pozycja musi być ukończona; brakujące przypisania są
     *   automatycznie uzupełniane edytowalną lub nową paletą działu. Dla zamówień korzystających
     *   z palet każda pozycja musi być ukończona i przypisana, a widoczne palety nie mogą być w trakcie pracy.
     *   Małe zamówienia bez trybu noContainers wymagają ukończenia pozycji, ale nie przypisania palet.
     *
     * Side effects:
     *
     * - Aktualizuje status zamówienia oraz źródłowych pozycji zamówienia magazynowego.
     *
     * - Wysyła zdarzenie socketowe do widoków zamówienia i magazynu.
     * - Może utworzyć automatyczne transporty kierowców i wysłać ich sockety; przy dostępnej konfiguracji zleca e-mail o gotowości działu.
     *
     * Touches:
     *
     * - Orders / Warehouse / Pallets / Drivers / Email / Sockets.
     *
     * Important:
     *
     * - Status źródłowych pozycji magazynowych zmienia się tylko dla pozycji powiązanych z tym zamówieniem działowym.
     */
    async markReadyForWarehouse(
        id: number,
        user: AppUser,
        sourceClientId?: string,
    ): Promise<OrderResponse> {
        const order = await this.ensureOrderReadyForWarehouse(id);
        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.write,
        });
        const readyOrderStatus = await this.ensureStatusExists(orderStatusCodes.sentToWarehouse);
        const warehouseReadyStatus = await ordersRepository.findWarehouseItemStatusByCode(
            warehouseItemStatusCodes.productionReady,
        );
        const automaticallyAssignPallet = order.sourceWarehouseOrder?.noContainers === true &&
            warehouseOrderUsesPallets(order.sourceWarehouseOrder.orderType);
        const [palletInProgressStatus, palletWaitingForPickupStatus] = automaticallyAssignPallet
            ? await Promise.all([
                ordersRepository.findPalletStatusByCode(palletStatusCodes.inProgress),
                ordersRepository.findPalletStatusByCode(palletStatusCodes.waitingForDriverPickup),
            ])
            : [null, null];
        if (
            automaticallyAssignPallet &&
            (!order.sourceWarehouseOrderId || !palletInProgressStatus || !palletWaitingForPickupStatus)
        ) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Nie można automatycznie przypisać palety do tego zamówienia.',
            );
        }
        const { order: updatedOrder, createdTransports } = await driverTriggersRepository.withDepartmentTransaction(order.departmentId, async (transaction) => {
            await lockWarehouseOrder(transaction, order.sourceWarehouseOrderId);
            // Recheck after acquiring the department lock, including repeated requests and cron races.
            const currentOrder = await this.ensureOrderReadyForWarehouse(id, transaction);
            const readyForWarehouseInput = {
                orderId: currentOrder.id,
                orderStatusId: readyOrderStatus.id,
                warehouseItemStatusId: warehouseReadyStatus?.id ?? null,
                sourceWarehouseOrderItemIds: currentOrder.items
                    .map((item) => item.sourceWarehouseOrderItemId)
                    .filter((itemId): itemId is number => Number.isInteger(itemId)),
            };
            const confirmedOrder = automaticallyAssignPallet
                ? await ordersRepository.markReadyForWarehouseWithoutPallets({
                    ...readyForWarehouseInput,
                    departmentId: order.departmentId,
                    departmentPalletPrefix: order.department.shortcut || order.department.slug,
                    sourceWarehouseOrderId: order.sourceWarehouseOrderId!,
                    palletInProgressStatusId: palletInProgressStatus!.id,
                    palletWaitingForPickupStatusId: palletWaitingForPickupStatus!.id,
                }, transaction)
                : await ordersRepository.markReadyForWarehouse(readyForWarehouseInput, transaction);
            const createdTransports = await driverAutomationService.createTransports(transaction, {
                departmentId: order.departmentId,
                createdById: user.id,
                flushOrderId: order.id,
            });
            return { order: confirmedOrder, createdTransports };
        });
        for (const transport of createdTransports) {
            broadcastDriverTransportChange({
                eventName: driverTransportSocketEvents.created,
                transport,
                actor: toSocketActor(user),
            });
        }

        broadcastOrderReadyForWarehouse(order.id, toSocketActor(user), sourceClientId);
        if (updatedOrder.sourceWarehouseOrderId) {
            broadcastWarehouseChange({
                eventName: orderSocketEvents.ordersChanged,
                warehouseOrderId: updatedOrder.sourceWarehouseOrderId,
                departmentOrderIds: [order.id],
                actor: toSocketActor(user),
                sourceClientId,
            });
        }
        if (
            !frontendUrl ||
            !updatedOrder.sourceWarehouseOrderId ||
            !updatedOrder.sourceWarehouseOrder
        ) {
            appLogger.warn({
                message:
                    'Department order ready email was not sent because its source warehouse order or frontend URL is missing.',
                departmentOrderId: updatedOrder.id,
            });
        } else {
            const warehouseOrderUrl = `${frontendUrl.replace(/\/$/, '')}/magazyn/zamowienia/${updatedOrder.sourceWarehouseOrderId}`;
            emailService
                .sendDepartmentOrderReady({
                    to: env.NOTIFICATION_EMAILS_RECIPIENTS,
                    departmentName: updatedOrder.department.name,
                    departmentOrderNumber: updatedOrder.name || `#${updatedOrder.id}`,
                    warehouseOrderNumber: updatedOrder.sourceWarehouseOrder.orderNumber,
                    warehouseOrderUrl,
                })
                .catch((error: unknown) => {
                    appLogger.error({
                        message: 'Failed to send department order ready email.',
                        departmentOrderId: updatedOrder.id,
                        error: error instanceof Error ? error.message : String(error),
                    });
                });
        }

        return toOrderResponse(updatedOrder);
    }

    private async ensureOrderExists(id: number) {
        const order = await ordersRepository.findOrderById(id);
        if (order) return order;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await ordersRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status zamówienia nie istnieje.');
    }

    /**
     * Weryfikuje, czy zamówienie może bezpiecznie opuścić dział i trafić do magazynu.
     *
     * Preconditions:
     *
     * - Sprawdza istnienie zamówienia, brak archiwizacji i wcześniejszego przekazania oraz ukończenie wszystkich pozycji niepustego zamówienia.
     *
     * Side effects:
     *
     * - Brak; przy niegotowych pozycjach lub paletach zgłasza błąd z danymi dla interfejsu.
     *
     * Important:
     *
     * - Przypisania i gotowość widocznych palet, również importowanych, sprawdza tylko dla zamówień korzystających z palet.
     */
    private async ensureOrderReadyForWarehouse(id: number, transaction?: Prisma.TransactionClient) {
        const order = await ordersRepository.findOrderReadySummary(id, transaction);
        if (!order) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
        }

        if (order.isArchived) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Nie można zgłosić archiwalnego zamówienia.',
            );
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zamówienie jest już wysłane na magazyn.');
        }

        const notReadyItems = order.items.filter((item) => !item.workflowStatus?.isTerminal);
        const usesPallets = order.sourceWarehouseOrder?.noContainers !== true && (
            !order.sourceWarehouseOrder ||
            warehouseOrderUsesPallets(order.sourceWarehouseOrder.orderType)
        );
        const unassignedItems = usesPallets ? order.items.filter((item) => !item.palletId) : [];
        const visiblePallets = usesPallets ? await ordersRepository.findVisiblePallets(order, transaction) : [];
        const notReadyPallets = visiblePallets.filter(
            (pallet) => pallet.workflowStatus.code === palletStatusCodes.inProgress,
        );

        if (
            order.items.length === 0 ||
            notReadyItems.length > 0 ||
            unassignedItems.length > 0 ||
            notReadyPallets.length > 0
        ) {
            const details: ReadyForWarehouseErrorDetails = {
                type: 'READY_FOR_WAREHOUSE_VALIDATION',
                hasItems: order.items.length > 0,
                notReadyItems: notReadyItems.length,
                unassignedItems: unassignedItems.length,
                notReadyPallets: notReadyPallets.length,
            };

            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                toReadyForWarehouseErrorMessage(details),
                true,
                details,
            );
        }

        return order;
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
}
