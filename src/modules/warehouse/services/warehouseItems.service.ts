import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { laserStatusCodes, orderStatusCodes } from '../../orders/constants/orders.const.js';
import { toWarehouseOrderItemResponse } from '../mappers/warehouseOrder.mapper.js';
import {
    WarehouseItemsRepository,
    type ErrorWarehouseItemWithDetails,
    type WarehouseItemWithDetails,
} from '../repository/warehouseItems.repository.js';
import { broadcastWarehouseOrderUpdated } from '../sockets/warehouseOrderSockets.js';
import {
    warehouseItemStatusCodes, warehouseOrderTypes,
} from '../constants/warehouse.const.js';
import type {
    AddWarehouseErrorItemToPalletRequest,
    CollectWarehouseItemRequest,
    SendWarehouseErrorItemToDepartmentRequest,
} from '../types/warehouseItems.request.types.js';
import type {
    DeleteWarehouseErrorItemResponse,
    SendWarehouseErrorItemToDepartmentResponse,
} from '../types/warehouseItems.response.types.js';
import type { WarehouseOrderItemResponse } from '../types/warehouseOrders.response.types.js';

const warehouseItemsRepository = new WarehouseItemsRepository();

export class WarehouseItemsService {
    async collectItem(
        orderId: number,
        itemId: number,
        input: CollectWarehouseItemRequest,
        userId: number | null,
    ): Promise<WarehouseOrderItemResponse> {
        const item = await this.ensureItemExists(orderId, itemId);
        this.ensureCollectionInProgress(item);
        if (item.workflowStatus.code !== warehouseItemStatusCodes.notCollected) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Można zebrać wyłącznie niezebraną pozycję.');
        }
        const status = await this.ensureStatusExists(warehouseItemStatusCodes.collected);
        if (item.warehouseOrder.orderType === warehouseOrderTypes.small) {
            if (!input.packageId) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Do zebrania pozycji małego zamówienia wymagane jest wskazanie paczki.');
            }
            if (!await warehouseItemsRepository.warehousePackageExists(orderId, input.packageId)) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Wskazana paczka nie należy do tego zamówienia magazynowego.');
            }
        }
        const palletId = item.warehouseOrder.orderType === warehouseOrderTypes.small
            ? null
            : item.warehouseOrder.noPallets
            ? await warehouseItemsRepository.findVirtualPalletId(orderId)
            : input.palletId;
        if (item.warehouseOrder.orderType !== warehouseOrderTypes.small && item.warehouseOrder.noPallets && !palletId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje automatycznej palety M01 dla trybu bez palet.');
        }
        if (item.warehouseOrder.orderType !== warehouseOrderTypes.small && !item.warehouseOrder.noPallets && !palletId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Do zebrania pozycji w trybie paletowym wymagane jest wskazanie palety.');
        }
        if (palletId && !await warehouseItemsRepository.warehousePalletExists(orderId, palletId)) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Wskazana paleta nie należy do tego zamówienia magazynowego.');
        }

        if (input.quantity && input.quantity > item.quantity) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Ilość częściowa nie może przekraczać ilości pozycji.');
        }

        if (
            input.quantity &&
            input.quantity < item.quantity &&
            status.code !== warehouseItemStatusCodes.collected
        ) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Częściowa zmiana ilości jest dostępna tylko przy zbieraniu.');
        }

        const updatedItem = await warehouseItemsRepository.updateItemStatus({
            item,
            statusId: status.id,
            statusCode: status.code,
            quantity: input.quantity,
            palletId,
            packageId: input.packageId,
        });

        broadcastWarehouseOrderUpdated(orderId, userId);

        return toWarehouseOrderItemResponse(updatedItem);
    }

    async uncollectItem(orderId: number, itemId: number, userId: number | null): Promise<WarehouseOrderItemResponse> {
        const item = await this.ensureItemExists(orderId, itemId);
        this.ensureCollectionInProgress(item);
        if (item.workflowStatus.code !== warehouseItemStatusCodes.collected) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Można cofnąć wyłącznie zebraną pozycję.');
        }
        const status = await this.ensureStatusExists(warehouseItemStatusCodes.notCollected);
        const updatedItem = await warehouseItemsRepository.updateItemStatus({ item, statusId: status.id, statusCode: status.code });
        broadcastWarehouseOrderUpdated(orderId, userId);
        return toWarehouseOrderItemResponse(updatedItem);
    }

    async deleteErrorItem(
        orderId: number,
        itemId: number,
        userId: number | null,
    ): Promise<DeleteWarehouseErrorItemResponse> {
        const item = await this.ensureErrorItemExists(orderId, itemId);
        this.ensureWarehouseOrderStatus(
            item.warehouseOrder.workflowStatus.code,
            ['IN_PRODUCTION_SHORTAGES'],
            'Pozycję można wysłać do działu wyłącznie podczas realizacji braków na produkcji.',
        );
        const deletedItem = await warehouseItemsRepository.deleteErrorItem(item);

        broadcastWarehouseOrderUpdated(orderId, userId);

        return {
            message: 'Pozycja została usunięta.',
            item: toWarehouseOrderItemResponse(deletedItem),
        };
    }

    async sendErrorItemToDepartment(
        orderId: number,
        itemId: number,
        input: SendWarehouseErrorItemToDepartmentRequest,
        userId: number | null,
    ): Promise<SendWarehouseErrorItemToDepartmentResponse> {
        const item = await this.ensureErrorItemExists(orderId, itemId);
        this.ensureWarehouseOrderStatus(
            item.warehouseOrder.workflowStatus.code,
            ['COLLECTING', 'IN_PRODUCTION_SHORTAGES'],
            'Pozycję można dodać do palety tylko podczas zbierania albo realizacji braków na produkcji.',
        );
        const departmentStatus = await this.ensureDepartmentOrderStatusExists(orderStatusCodes.active);
        const laserStatus = await this.ensureLaserStatusExists(laserStatusCodes.waiting);
        const inProductionStatus = await this.ensureStatusExists(warehouseItemStatusCodes.inProduction);
        const result = await warehouseItemsRepository.sendErrorItemToDepartment({
            item,
            departmentOrderStatusId: departmentStatus.id,
            laserStatusId: laserStatus.id,
            warehouseInProductionStatusId: inProductionStatus.id,
            createIfMissing: input.createIfMissing,
        });

        if (!result) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Brak aktywnego zamówienia działowego. Potwierdź utworzenie nowego zamówienia.',
            );
        }

        broadcastWarehouseOrderUpdated(orderId, userId);

        return {
            item: toWarehouseOrderItemResponse(result.item),
            departmentOrder: {
                id: result.departmentOrder.id,
                orderNumber: result.departmentOrder.name,
                department: result.departmentOrder.department?.slug ?? null,
                departmentName: result.departmentOrder.department?.name ?? null,
            },
            createdDepartmentOrder: result.created,
        };
    }

    async addErrorItemToPallet(
        orderId: number,
        itemId: number,
        input: AddWarehouseErrorItemToPalletRequest,
        userId: number | null,
    ): Promise<WarehouseOrderItemResponse> {
        const item = await this.ensureErrorItemExists(orderId, itemId);
        const palletExists = await warehouseItemsRepository.warehousePalletExists(orderId, input.palletId);

        if (!palletExists) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono palety magazynowej.');
        }

        const collectedStatus = await this.ensureStatusExists(warehouseItemStatusCodes.collected);
        const updatedItem = await warehouseItemsRepository.addErrorItemToPallet({
            item,
            palletId: input.palletId,
            collectedStatusId: collectedStatus.id,
        });

        broadcastWarehouseOrderUpdated(orderId, userId);

        return toWarehouseOrderItemResponse(updatedItem);
    }

    private async ensureItemExists(orderId: number, itemId: number): Promise<WarehouseItemWithDetails> {
        const item = await warehouseItemsRepository.findItemById(orderId, itemId);
        if (item) return item;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pozycji zamówienia magazynowego.');
    }

    private ensureCollectionInProgress(item: WarehouseItemWithDetails): void {
        if (item.warehouseOrder.workflowStatus.code === 'COLLECTING') return;
        throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycje można zbierać lub oznaczać jako niezebrane wyłącznie podczas zbierania zamówienia.');
    }

    private ensureWarehouseOrderStatus(
        currentStatus: string,
        allowedStatuses: string[],
        message: string,
    ): void {
        if (allowedStatuses.includes(currentStatus)) return;

        throw new AppError(ErrorNames.CONFLICT, 409, message);
    }

    private async ensureErrorItemExists(orderId: number, itemId: number): Promise<ErrorWarehouseItemWithDetails> {
        const item = await warehouseItemsRepository.findErrorItemById(orderId, itemId);

        if (!item) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pozycji zamówienia magazynowego.');
        }

        if (item.workflowStatus.code === warehouseItemStatusCodes.error) return item;

        throw new AppError(ErrorNames.CONFLICT, 409, 'Ta akcja jest dostępna tylko dla pozycji w statusie Błąd.');
    }

    private async ensureStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await warehouseItemsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status pozycji magazynowej nie istnieje.');
    }

    private async ensureDepartmentOrderStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await warehouseItemsRepository.findDepartmentOrderStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status zamówienia działowego nie istnieje.');
    }

    private async ensureLaserStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await warehouseItemsRepository.findLaserStatusByCode(code);
        if (status) return status;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Status lasera nie istnieje.');
    }
}
