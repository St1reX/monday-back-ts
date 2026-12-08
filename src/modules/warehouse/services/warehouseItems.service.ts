import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { laserStatusCodes, orderStatusCodes } from '../../orders/constants/orders.const.js';
import { toWarehouseOrderItemResponse } from '../mappers/warehouseOrder.mapper.js';
import {
    WarehouseItemsRepository,
    type ErrorWarehouseItemWithDetails,
    type WarehouseItemWithDetails,
} from '../repository/warehouseItems.repository.js';
import {
    warehouseItemStatusCodes,
    warehouseOrderStatusCodes,
    warehouseOrderTypes,
} from '../constants/warehouse.const.js';
import type {
    AddWarehouseErrorItemToPalletRequest,
    CollectWarehouseItemRequest,
    SendWarehouseErrorItemToDepartmentRequest,
} from '../types/requests/warehouseItems.request.types.js';
import type {
    DeleteWarehouseItemResponse,
    SendWarehouseErrorItemToDepartmentResponse,
} from '../types/responses/warehouseItems.response.types.js';
import type { WarehouseOrderItemResponse } from '../types/responses/warehouseOrders.response.types.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toSocketActor } from '../../../sockets/socketActor.js';
import { broadcastOrderItemsChanged } from '../../orders/sockets/orderItemSockets.js';

const warehouseItemsRepository = new WarehouseItemsRepository();

export class WarehouseItemsService {
    /**
     * Potwierdza zebranie pozycji magazynowej i przypisuje ją do właściwego nośnika pakowania.
     *
     * Preconditions:
     *
     * - Zamówienie jest w trakcie zbierania, a pozycja nie była wcześniej zebrana.
     *
     * - Małe zamówienie wymaga paczki; pozostałe wymagają palety albo automatycznej palety M01 w trybie bez palet.
     *
     * Side effects:
     *
     * - Zmienia status pozycji na zebraną oraz zapisuje paczkę, paletę i ewentualną ilość częściową.
     *
     * Touches:
     *
     * - Warehouse / Packages / Pallets.
     *
     * Important:
     *
     * - W trybie bez palet nie wolno pobierać palety z wejścia — wszystkie pozycje muszą trafić do tej samej wirtualnej palety M01.
     * - Przy częściowym zebraniu zwraca pozostałą niezebraną część; zebraną ilość tworzy osobno lub scala z pasującą pozycją.
     * - Przy zebraniu całej ilości scalenie z pasującą pozycją może zmienić ID zwracanego rekordu.
     */
    async collectItem(
        orderId: number,
        itemId: number,
        input: CollectWarehouseItemRequest,
    ): Promise<WarehouseOrderItemResponse> {
        const item = await this.ensureItemExists(orderId, itemId);
        this.ensureCollectionInProgress(item);
        if (item.workflowStatus.code !== warehouseItemStatusCodes.notCollected) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Można zebrać wyłącznie niezebraną pozycję.');
        }
        const status = await this.ensureStatusExists(warehouseItemStatusCodes.collected);
        const { orderType, noContainers } = item.warehouseOrder;
        const isSmallOrder = orderType === warehouseOrderTypes.small;
        const packageId = isSmallOrder
            ? noContainers ? await warehouseItemsRepository.findVirtualPackageId(orderId) : input.packageId ?? null
            : null;
        if (isSmallOrder) {
            if (!packageId) {
                if (noContainers) {
                    throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje paczki P01 dla trybu bez paczek.');
                }
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Do zebrania pozycji małego zamówienia wymagane jest wskazanie paczki.');
            }
            if (!noContainers && !await warehouseItemsRepository.warehousePackageExists(orderId, packageId)) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Wskazana paczka nie należy do tego zamówienia magazynowego.');
            }
        }
        const palletId = isSmallOrder
            ? null
            : noContainers
            ? await warehouseItemsRepository.findVirtualPalletId(orderId)
            : input.palletId;
        if (!isSmallOrder && noContainers && !palletId) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Brakuje automatycznej palety M01 dla trybu bez palet.');
        }
        if (!isSmallOrder && !noContainers && !palletId) {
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
            packageId,
        });
        if (!updatedItem) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja lub etap zbierania zmieniły się w trakcie operacji.');
        }

        return toWarehouseOrderItemResponse(updatedItem);
    }

    /**
     * Cofa zebranie pozycji wyłącznie podczas zbierania zamówienia, usuwając przypisanie paczki lub palety.
     * Może scalić ilość z pasującą niezebraną pozycją i zwrócić jej rekord zamiast pierwotnego.
     */
    async uncollectItem(orderId: number, itemId: number): Promise<WarehouseOrderItemResponse> {
        const item = await this.ensureItemExists(orderId, itemId);
        this.ensureCollectionInProgress(item);
        if (item.workflowStatus.code !== warehouseItemStatusCodes.collected) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Można cofnąć wyłącznie zebraną pozycję.');
        }
        const status = await this.ensureStatusExists(warehouseItemStatusCodes.notCollected);
        const updatedItem = await warehouseItemsRepository.updateItemStatus({ item, statusId: status.id, statusCode: status.code });
        if (!updatedItem) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja lub etap zbierania zmieniły się w trakcie operacji.');
        }
        return toWarehouseOrderItemResponse(updatedItem);
    }

    /**
     * W transakcji zwalnia rezerwacje bufora i usuwa pozycję magazynową wraz z powiązanymi pozycjami działowymi.
     * Usuwa także zamówienie działowe, jeśli usuwana pozycja jest jego jedyną pozycją; powiadamia socketami zmienione zamówienia działowe.
     */
    async deleteItem(
        orderId: number,
        itemId: number,
        user: AppUser | undefined,
        sourceClientId?: string,
    ): Promise<DeleteWarehouseItemResponse> {
        const item = await this.ensureItemExists(orderId, itemId);
        const deletedDepartmentOrderItems = await warehouseItemsRepository.deleteItem(item);
        const itemIdsByOrder = new Map<number, number[]>();
        deletedDepartmentOrderItems.forEach(({ orderId: departmentOrderId, itemId: departmentItemId }) => {
            itemIdsByOrder.set(departmentOrderId, [
                ...(itemIdsByOrder.get(departmentOrderId) ?? []),
                departmentItemId,
            ]);
        });
        itemIdsByOrder.forEach((itemIds, departmentOrderId) => {
            broadcastOrderItemsChanged(departmentOrderId, itemIds, toSocketActor(user), { sourceClientId });
        });

        return { message: 'Pozycja została usunięta.' };
    }

    /**
     * Przekazuje niezebraną pozycję błędną do realizacji przez dział produkcyjny.
     *
     * Preconditions:
     *
     * - Pozycja ma status błędu, a zamówienie jest podczas zbierania lub obsługi braków.
     *
     * Side effects:
     *
     * - Tworzy albo wykorzystuje aktywne zamówienie działowe, tworzy jego pozycję i ustawia magazynową pozycję jako produkowaną.
     *
     * Touches:
     *
     * - Warehouse / Orders / Lasers.
     *
     * Important:
     *
     * - Gdy brak aktywnego zamówienia działowego, metoda nie tworzy go bez wyraźnej flagi `createIfMissing`.
     */
    async sendErrorItemToDepartment(
        orderId: number,
        itemId: number,
        input: SendWarehouseErrorItemToDepartmentRequest,
    ): Promise<SendWarehouseErrorItemToDepartmentResponse> {
        const item = await this.ensureErrorItemExists(orderId, itemId);
        this.ensureWarehouseOrderStatus(
            item.warehouseOrder.workflowStatus.code,
            [
                warehouseOrderStatusCodes.collecting,
                warehouseOrderStatusCodes.inProductionShortages,
            ],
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
        if (result === 'item_status_changed') {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja lub status zamówienia zmieniły się w trakcie przekazywania do produkcji.');
        }

        if (!result) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Brak aktywnego zamówienia działowego. Potwierdź utworzenie nowego zamówienia.',
            );
        }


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

    /**
     * Przypisuje pozycję w statusie błędu do palety magazynowej tego zamówienia podczas zbierania lub produkcji braków.
     * Ustawia status zebrania, odpina paczkę i czyści przyczynę błędu; odrzuca równoległą zmianę pozycji lub etapu zamówienia.
     */
    async addErrorItemToPallet(
        orderId: number,
        itemId: number,
        input: AddWarehouseErrorItemToPalletRequest,
    ): Promise<WarehouseOrderItemResponse> {
        const item = await this.ensureErrorItemExists(orderId, itemId);
        this.ensureWarehouseOrderStatus(
            item.warehouseOrder.workflowStatus.code,
            [
                warehouseOrderStatusCodes.collecting,
                warehouseOrderStatusCodes.inProductionShortages,
            ],
            'Pozycję można dodać do palety tylko podczas zbierania albo realizacji braków na produkcji.',
        );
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
        if (!updatedItem) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Pozycja lub status zamówienia zmieniły się w trakcie dodawania do palety.');
        }

        return toWarehouseOrderItemResponse(updatedItem);
    }

    private async ensureItemExists(orderId: number, itemId: number): Promise<WarehouseItemWithDetails> {
        const item = await warehouseItemsRepository.findItemById(orderId, itemId);
        if (item) return item;

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono pozycji zamówienia magazynowego.');
    }

    private ensureCollectionInProgress(item: WarehouseItemWithDetails): void {
        if (item.warehouseOrder.workflowStatus.code === warehouseOrderStatusCodes.collecting) return;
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
