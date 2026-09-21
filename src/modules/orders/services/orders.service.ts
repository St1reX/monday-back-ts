import type { WorkflowStatus } from '@prisma/client';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getUploadFilePathByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { palletStatusCodes } from '../../pallets/constants/pallets.const.js';
import {
    assertDepartmentAccess,
    assertModuleAccess,
} from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import {
    orderStatusCodes,
} from '../constants/orders.const.js';
import {
    warehouseItemStatusCodes,
    warehouseOrderUsesPallets,
} from '../../warehouse/constants/warehouse.const.js';
import {
    toOrderContractorResponse,
    toOrderResponse,
    toReadyForWarehouseErrorMessage,
} from '../mappers/order.mapper.js';
import { OrdersRepository } from '../repository/orders.repository.js';
import {
    broadcastOrderArchived,
    broadcastOrderCreated,
    broadcastOrderMetadataUpdated,
    broadcastOrderReadyForWarehouse,
    broadcastOrderUpdated,
} from '../sockets/orderSockets.js';
import type {
    CreateOrderRequest,
    GetOrdersQuery,
    PatchOrderMenuRequest,
    PatchOrderRequest,
} from '../types/requests/orders.request.types.js';
import type {
    OrderContractorResponse,
    OrderResponse,
    ReadyForWarehouseErrorDetails,
} from '../types/responses/orders.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const ordersRepository = new OrdersRepository();

export class OrdersService {
    async getOrders(query: GetOrdersQuery): Promise<OrderResponse[]> {
        const orders = await ordersRepository.findOrders(query);

        return orders.map(toOrderResponse);
    }

    async getOrder(id: number): Promise<OrderResponse> {
        const order = await this.ensureOrderExists(id);

        return toOrderResponse(order);
    }

    async getOrderDxfArchive(id: number): Promise<{
        archiveName: string;
        files: Array<{ filePath: string; archiveName: string }>;
    } | null> {
        const order = await ordersRepository.findOrderDxfArchive(id);
        if (!order) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Zamówienie nie istnieje.');
        }

        const archiveNames = new Map<string, number>();
        const addedFilePaths = new Set<string>();
        const files: Array<{ filePath: string; archiveName: string }> = [];

        for (const item of order.items) {
            for (const dxfFile of item.product.dxfFiles) {
                if (addedFilePaths.has(dxfFile.filePath)) continue;

                const filePath = getUploadFilePathByPublicPath(dxfFile.filePath);
                if (!filePath) continue;

                try {
                    if (!(await fs.stat(filePath)).isFile()) continue;
                } catch {
                    continue;
                }

                addedFilePaths.add(dxfFile.filePath);
                const originalName = path.basename(dxfFile.originalName || dxfFile.filePath);
                const safeName = path
                    .basename(`${item.product.skuCode}--${originalName}`)
                    .replace(/[^a-zA-Z0-9._-]/g, '_') || 'plik.dxf';
                const occurrence = archiveNames.get(safeName) ?? 0;
                archiveNames.set(safeName, occurrence + 1);
                const extension = path.extname(safeName);
                const archiveName = occurrence === 0
                    ? safeName
                    : `${path.basename(safeName, extension)} (${occurrence + 1})${extension}`;

                files.push({ filePath, archiveName });
            }
        }

        if (!files.length) return null;

        const safeOrderName = path
            .basename(order.name || `zamowienie-${id}`)
            .replace(/[^a-zA-Z0-9._-]/g, '_') || `zamowienie-${id}`;

        return {
            archiveName: `${safeOrderName}.zip`,
            files,
        };
    }

    async getStatuses(): Promise<StatusResponse[]> {
        const statuses = await ordersRepository.findStatuses();

        return statuses.map(toStatusResponse);
    }

    async getContractors(): Promise<OrderContractorResponse[]> {
        const contractors = await ordersRepository.findContractors();

        return contractors.map(toOrderContractorResponse);
    }

    async createOrder(input: CreateOrderRequest, user: AppUser): Promise<OrderResponse> {
        await this.ensureDepartmentExists(input.departmentId);
        if (input.contractorId) {
            await this.ensureContractorExists(input.contractorId);
        }

        const status = await this.ensureStatusExists(input.status);
        const order = await ordersRepository.createOrder(input, status.id);

        broadcastOrderCreated(order.id, toSocketActor(user));

        return toOrderResponse(order);
    }

    async patchOrder(id: number, input: PatchOrderRequest, user: AppUser): Promise<OrderResponse> {
        const currentOrder = await this.ensureOrderExists(id);
        this.ensureOrderMutable(currentOrder);

        if (input.departmentId) {
            await this.ensureDepartmentExists(input.departmentId);
        }

        if (input.contractorId) {
            await this.ensureContractorExists(input.contractorId);
        }

        const status = input.status ? await this.ensureStatusExists(input.status) : null;
        const order = await ordersRepository.updateOrder(id, {
            ...input,
            statusId: status?.id,
        });

        broadcastOrderUpdated(order.id, toSocketActor(user));

        return toOrderResponse(order);
    }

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
        assertModuleAccess(user, { module: modules.orders, level: accessLevels.write });

        const order = await ordersRepository.updateOrder(id, {
            dateTo: input.dateTo,
            notes: input.notes,
        });

        broadcastOrderMetadataUpdated(order.department.slug, order.id, toSocketActor(user), sourceClientId);

        return toOrderResponse(order);
    }

    async deleteOrder(id: number, user: AppUser): Promise<void> {
        const currentOrder = await this.ensureOrderExists(id);
        this.ensureOrderMutable(currentOrder);

        const archivedStatus = await ordersRepository.findStatusByCode(orderStatusCodes.archived);
        const order = await ordersRepository.archiveOrder(id, archivedStatus?.id || null);

        broadcastOrderArchived(order.id, toSocketActor(user));
    }

    async deleteOrderPermanently(id: number, user: AppUser): Promise<void> {
        const order = await this.ensureOrderExists(id);
        this.ensureOrderMutable(order);

        assertDepartmentAccess(user, {
            department: order.department.slug,
            level: accessLevels.manage,
        });
        assertModuleAccess(user, {
            module: modules.orders,
            level: accessLevels.manage,
        });

        await ordersRepository.deleteOrderPermanently(id);
        broadcastOrderArchived(id, toSocketActor(user));
    }

    /**
     * Przekazuje kompletne zamówienie działowe do realizacji przez magazyn.
     *
     * Preconditions:
     *
     * - Zamówienie nie jest archiwalne ani wcześniej wysłane na magazyn.
     *
     * - Każda pozycja jest ukończona i przypisana do palety, a każda paleta jest gotowa.
     *
     * Side effects:
     *
     * - Aktualizuje status zamówienia oraz źródłowych pozycji zamówienia magazynowego.
     *
     * - Wysyła zdarzenie socketowe do widoków zamówienia i magazynu.
     *
     * Touches:
     *
     * - Orders / Warehouse / Pallets / Sockets.
     *
     * Important:
     *
     * - Status źródłowych pozycji magazynowych zmienia się tylko dla pozycji powiązanych z tym zamówieniem działowym.
     */
    async markReadyForWarehouse(id: number, user: AppUser, sourceClientId?: string): Promise<OrderResponse> {
        const order = await this.ensureOrderReadyForWarehouse(id);
        const readyOrderStatus = await this.ensureStatusExists(orderStatusCodes.sentToWarehouse);
        const warehouseReadyStatus = await ordersRepository.findWarehouseItemStatusByCode(
            warehouseItemStatusCodes.productionReady,
        );
        const sourceWarehouseOrderItemIds = order.items
            .map((item) => item.sourceWarehouseOrderItemId)
            .filter((itemId): itemId is number => Number.isInteger(itemId));
        const updatedOrder = await ordersRepository.markReadyForWarehouse({
            orderId: order.id,
            orderStatusId: readyOrderStatus.id,
            warehouseItemStatusId: warehouseReadyStatus?.id || null,
            sourceWarehouseOrderItemIds,
        });

        broadcastOrderReadyForWarehouse(order.id, toSocketActor(user), sourceClientId);

        return toOrderResponse(updatedOrder);
    }

    private async ensureOrderExists(id: number) {
        const order = await ordersRepository.findOrderById(id);
        if (order) return order;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Zamówienie nie istnieje.',
        );
    }

    private async ensureDepartmentExists(id: number): Promise<void> {
        const exists = await ordersRepository.departmentExists(id);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Dział nie istnieje.',
        );
    }

    private async ensureContractorExists(id: number): Promise<void> {
        const exists = await ordersRepository.contractorExists(id);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Kontrahent nie istnieje.',
        );
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await ordersRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status zamówienia nie istnieje.',
        );
    }

    /**
     * Weryfikuje, czy zamówienie może bezpiecznie opuścić dział i trafić do magazynu.
     *
     * Preconditions:
     *
     * - Zamówienie istnieje.
     *
     * Side effects:
     *
     * - Brak; w razie niespełnienia warunków zwraca błąd z danymi dla interfejsu.
     *
     * Important:
     *
     * - Sprawdzane są wyłącznie palety widoczne dla zamówienia, również te zaimportowane z magazynu.
     */
    private async ensureOrderReadyForWarehouse(id: number) {
        const order = await ordersRepository.findOrderReadySummary(id);
        if (!order) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Zamówienie nie istnieje.',
            );
        }

        if (order.isArchived) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Nie można zgłosić archiwalnego zamówienia.',
            );
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Zamówienie jest już wysłane na magazyn.',
            );
        }

        const notReadyItems = order.items.filter((item) =>
            !item.workflowStatus?.isTerminal,
        );
        const usesPallets = !order.sourceWarehouseOrder || warehouseOrderUsesPallets(order.sourceWarehouseOrder.orderType);
        const unassignedItems = usesPallets
            ? order.items.filter((item) => !item.palletId)
            : [];
        const visiblePallets = usesPallets
            ? await ordersRepository.findVisiblePallets(order)
            : [];
        const notReadyPallets = visiblePallets.filter((pallet) =>
            pallet.workflowStatus.code === palletStatusCodes.inProgress,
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
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać archiwalnego zamówienia.');
        }

        if (order.workflowStatus?.code === orderStatusCodes.sentToWarehouse) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmieniać zamówienia wysłanego na magazyn.');
        }
    }

}
