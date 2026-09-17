import type { WorkflowStatus } from '@prisma/client';
import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getUploadDirectory } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import {
    warehouseItemStatusCodes,
    warehouseOrderStatusCodes,
    warehouseOrderTypes,
} from '../constants/warehouse.const.js';
import { toWarehouseOrderResponse } from '../mappers/warehouseOrder.mapper.js';
import {
    WarehouseOrdersRepository,
    type WarehouseOrderProduct,
    type WarehouseOrderWithDetails,
} from '../repository/warehouseOrders.repository.js';
import { WarehouseOrderImportService } from './warehouseOrderImport.service.js';
import {
    broadcastWarehouseOrderCreated,
    broadcastWarehouseOrderUpdated,
} from '../sockets/warehouseOrderSockets.js';
import type {
    CreateWarehouseOrderRequest,
    FinishWarehouseCollectionRequest,
    GetWarehouseOrdersQuery,
    MarkWarehouseOrderReadyForTransportRequest,
    StartWarehouseCollectionRequest,
    WarehouseOrderImportRequest,
} from '../types/warehouseOrders.request.types.js';
import type { WarehouseOrderResponse } from '../types/warehouseOrders.response.types.js';
import type { WarehouseOrderImportValidationResponse } from '../types/warehouseOrderImport.types.js';
import type { UploadedFile } from '../../../types/upload.types.js';
import type { WarehouseOrderFilesUploadResponse } from '../types/warehouseOrderFiles.response.types.js';
import { WarehousePalletsService } from '../../pallets/services/warehousePallets.service.js';
import { palletStatusCodes } from '../../pallets/constants/pallets.const.js';
import { PackageService } from '../../package/services/package.service.js';

const warehouseOrdersRepository = new WarehouseOrdersRepository();
const warehouseOrderImportService = new WarehouseOrderImportService(
    warehouseOrdersRepository,
);
const warehousePalletsService = new WarehousePalletsService();
const packageService = new PackageService();

export class WarehouseOrdersService {
    async getOrders(
        query: GetWarehouseOrdersQuery,
    ): Promise<WarehouseOrderResponse[]> {
        if (query.status) await this.ensureOrderStatusExists(query.status);

        const orders = await warehouseOrdersRepository.findOrders(query);

        return orders.map((order) => toWarehouseOrderResponse(order));
    }

    async getOrder(id: number): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);

        return toWarehouseOrderResponse(order, true);
    }

    async uploadOrderFiles(
        id: number,
        files: UploadedFile[],
    ): Promise<WarehouseOrderFilesUploadResponse> {
        await this.ensureOrderExists(id);

        return { orderId: id, files };
    }

    async getOrderFilesArchive(id: number): Promise<{
        archiveName: string;
        directory: string;
        files: Array<{ fileName: string; archiveName: string }>;
    }> {
        const order = await this.ensureOrderExists(id);
        const directory = getUploadDirectory('warehouse', 'orders', String(id), 'documents');
        let entries: Dirent[] = [];

        try {
            entries = await fs.readdir(directory, { withFileTypes: true });
        } catch {
            entries = [];
        }
        const archiveNames = new Map<string, number>();
        const files = entries
            .filter((entry) => entry.isFile())
            .map((entry) => {
                const separatorIndex = entry.name.indexOf('--');
                const originalName = separatorIndex >= 0
                    ? entry.name.slice(separatorIndex + 2)
                    : entry.name;
                const occurrence = archiveNames.get(originalName) ?? 0;
                archiveNames.set(originalName, occurrence + 1);
                const extension = path.extname(originalName);
                const baseName = path.basename(originalName, extension);

                return {
                    fileName: entry.name,
                    archiveName: occurrence
                        ? `${baseName} (${occurrence + 1})${extension}`
                        : originalName,
                };
            });
        const safeOrderNumber = order.orderNumber.replace(/[^a-zA-Z0-9._-]/g, '_');

        return {
            archiveName: `${safeOrderNumber || `zamowienie-${id}`}-pliki.zip`,
            directory,
            files,
        };
    }

    async getItemStatuses(): Promise<StatusResponse[]> {
        const statuses = await warehouseOrdersRepository.findItemStatuses();

        return statuses.map(toStatusResponse);
    }

    async createOrder(
        input: CreateWarehouseOrderRequest,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const orderStatus = await this.ensureOrderStatusExists(
            warehouseOrderStatusCodes.new,
        );
        const itemStatus = await this.ensureItemStatusExists(
            warehouseItemStatusCodes.notCollected,
        );
        const products = await this.resolveProducts(input);
        const orderNumber =
            input.orderNumber ||
            (await warehouseOrderImportService.createOrderNumber(input.company));

        if (await warehouseOrdersRepository.orderNumberExists(orderNumber)) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Numer zamówienia magazynowego już istnieje.',
            );
        }

        const order = await warehouseOrdersRepository.createOrder({
            data: input,
            orderNumber,
            orderStatusId: orderStatus.id,
            itemStatusId: itemStatus.id,
            createdBy: user?.id ?? null,
            products,
        });

        broadcastWarehouseOrderCreated(order.id, user?.id ?? null);

        return toWarehouseOrderResponse(order, true);
    }

    async validateImport(
        input: WarehouseOrderImportRequest,
        filePath: string,
    ): Promise<WarehouseOrderImportValidationResponse> {
        return warehouseOrderImportService.validate(input, filePath);
    }

    async createOrderFromImport(
        input: WarehouseOrderImportRequest,
        filePath: string,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const orderStatus = await this.ensureOrderStatusExists(
            warehouseOrderStatusCodes.new,
        );
        const itemStatus = await this.ensureItemStatusExists(
            warehouseItemStatusCodes.notCollected,
        );
        const order = await warehouseOrderImportService.create({
            request: input,
            filePath,
            createdBy: user?.id ?? null,
            orderStatusId: orderStatus.id,
            itemStatusId: itemStatus.id,
        });

        broadcastWarehouseOrderCreated(order.id, user?.id ?? null);

        return toWarehouseOrderResponse(order, true);
    }

    async sendToCollection(id: number, user: AppUser | null): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.new);
        const status = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.readyForCollection);

        const updatedOrder = await warehouseOrdersRepository.setReadyForCollection({
            orderId: id,
            statusId: status.id,
            statusCode: status.code,
        });

        broadcastWarehouseOrderUpdated(updatedOrder.id, user?.id ?? null);

        return toWarehouseOrderResponse(updatedOrder, true);
    }

    async startCollection(
        id: number,
        input: StartWarehouseCollectionRequest,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        if (order.archivedAt) throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można rozpocząć zarchiwizowanego zamówienia.');
        if (![warehouseOrderStatusCodes.readyForCollection, warehouseOrderStatusCodes.collecting].includes(order.workflowStatus.code as never)) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Zbieranie można rozpocząć wyłącznie dla zamówienia gotowego do zbierania.');
        }
        if (input.createSession && !user) throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Sesja zbierania wymaga zalogowanego użytkownika.');
        const noPallets = input.noPallets ?? order.noPallets;
        const invertedPacking = input.invertedPacking ?? order.invertedPacking;
        if (order.orderType === warehouseOrderTypes.small && (noPallets || invertedPacking)) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Tryby bez palet i inwersji nie są dostępne dla małego zamówienia.');
        }
        if (invertedPacking && !noPallets) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Inwersja pakowania jest dostępna tylko w trybie bez palet.');
        }
        if (order.packingStartedAt && (
            noPallets !== order.noPallets ||
            invertedPacking !== order.invertedPacking
        )) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Tryb pakowania można wybrać wyłącznie przy pierwszym rozpoczęciu zbierania.');
        }
        const collectingStatus = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.collecting);
        const collectedItemStatus = invertedPacking
            ? await this.ensureItemStatusExists(warehouseItemStatusCodes.collected)
            : null;
        const virtualPalletStatus = noPallets
            ? await warehouseOrdersRepository.findPalletStatusByCode(palletStatusCodes.inProgress)
            : null;
        if (noPallets && !virtualPalletStatus) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 500, 'Brakuje statusu początkowego palety magazynowej.');
        }
        const updatedOrder = await warehouseOrdersRepository.startCollection({
            orderId: id,
            collectingStatusId: collectingStatus.id,
            createSession: input.createSession,
            userId: user?.id ?? null,
            noPallets,
            invertedPacking,
            collectedItemStatusId: collectedItemStatus?.id ?? null,
            virtualPalletStatusId: virtualPalletStatus?.id ?? null,
        });
        broadcastWarehouseOrderUpdated(id, user?.id ?? null);
        return toWarehouseOrderResponse(updatedOrder, true);
    }

    async finishCollection(
        id: number,
        input: FinishWarehouseCollectionRequest,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.collecting);
        if (!input.force && !user) throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Zakończenie sesji wymaga zalogowanego użytkownika.');
        const sessionResult = await warehouseOrdersRepository.finishCollectionSession({ orderId: id, userId: user?.id ?? null, force: input.force });
        if (sessionResult.pendingSessions > 0) return toWarehouseOrderResponse(sessionResult.order, true);

        const latestOrder = await this.ensureOrderExists(id);
        const orderStatus = await this.ensureOrderStatusExists(warehouseOrderStatusCodes.inProductionShortages);
        if (!latestOrder.items.some((item) => item.workflowStatus.code === warehouseItemStatusCodes.notCollected)) {
            const updatedOrder = await warehouseOrdersRepository.completeCollectionWithoutShortages(id, orderStatus.id);
            broadcastWarehouseOrderUpdated(id, user?.id ?? null);
            return toWarehouseOrderResponse(updatedOrder, true);
        }
        const itemStatus = await this.ensureItemStatusExists(warehouseItemStatusCodes.inProduction);
        const shortageStatus = await warehouseOrdersRepository.findShortageStatusByCode('TODO');
        const departmentStatus = latestOrder.orderType === warehouseOrderTypes.small
            ? null
            : await warehouseOrdersRepository.findDepartmentOrderStatusByCode('ACTIVE');
        const laserStatus = latestOrder.orderType === warehouseOrderTypes.small
            ? null
            : await warehouseOrdersRepository.findLaserStatusByCode('LASER_WAITING');
        if (!shortageStatus || (latestOrder.orderType !== warehouseOrderTypes.small && (!departmentStatus || !laserStatus))) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 500, 'Brakuje statusów wymaganych do przekazania braków do produkcji.');
        }
        const updatedOrder = await warehouseOrdersRepository.distributeUncollectedItems({
            orderId: id,
            orderStatusId: orderStatus.id,
            warehouseItemStatusId: itemStatus.id,
            departmentOrderStatusId: departmentStatus?.id ?? null,
            laserStatusId: laserStatus?.id ?? null,
            shortageStatusId: shortageStatus.id,
        });
        broadcastWarehouseOrderUpdated(id, user?.id ?? null);
        return toWarehouseOrderResponse(updatedOrder, true);
    }

    async markReadyForTransport(id: number, input: MarkWarehouseOrderReadyForTransportRequest, user: AppUser | null): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.inProductionShortages);
        const pendingDepartmentOrders = order.departmentOrders.some(
            (departmentOrder) => !departmentOrder.workflowStatus?.isTerminal,
        );
        if (pendingDepartmentOrders) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wszystkie zamówienia działowe muszą osiągnąć status terminalny.');
        }
        if (order.orderType === warehouseOrderTypes.small) {
            await packageService.prepareMissingLabelsForTransport(id, input.packages, user);
            const updatedOrder = await warehouseOrdersRepository.markSmallOrderReadyForTransport({
                orderId: id,
                packages: input.packages,
            });
            broadcastWarehouseOrderUpdated(id, user?.id ?? null);
            return toWarehouseOrderResponse(updatedOrder, true);
        }
        if (input.pallets.length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                order.noPallets
                    ? 'Dodaj co najmniej jedną deklarację wagi palety.'
                    : 'Uzupełnij ręczne wagi wszystkich palet.',
            );
        }
        return order.noPallets
            ? warehousePalletsService.finalizeNoPalletsTransport(id, { pallets: input.pallets.map(({ manualWeightKg }) => ({ manualWeightKg })) }, user)
            : warehousePalletsService.finalizePalletsTransport(id, { pallets: input.pallets }, user);
    }

    async ship(
        id: number,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        this.ensureStatus(order.workflowStatus.code, warehouseOrderStatusCodes.waitingForTransport);

        const shippedStatus = await this.ensureOrderStatusExists(
            warehouseOrderStatusCodes.shipped,
        );
        const terminalShortageStatusIds =
            await warehouseOrdersRepository.findTerminalShortageStatusIds();
        const shippedOrder = await warehouseOrdersRepository.shipOrder({
            orderId: id,
            shippedStatusId: shippedStatus.id,
            terminalShortageStatusIds,
        });

        broadcastWarehouseOrderUpdated(shippedOrder.id, user?.id ?? null);
        return toWarehouseOrderResponse(shippedOrder, true);
    }

    async deleteOrder(id: number, user: AppUser | null): Promise<void> {
        const order = await this.ensureOrderExists(id);
        if (order.workflowStatus.code === warehouseOrderStatusCodes.shipped || order.archivedAt) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Wysłanego zamówienia nie można usunąć.');
        }
        await warehouseOrdersRepository.deleteOrderWithDependencies(id);
        broadcastWarehouseOrderUpdated(id, user?.id ?? null);
    }

    private async ensureOrderExists(
        id: number,
    ): Promise<WarehouseOrderWithDetails> {
        const order = await warehouseOrdersRepository.findOrderById(id);
        if (order) return order;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Nie znaleziono zamówienia magazynowego.',
        );
    }

    private ensureStatus(currentStatus: string, expectedStatus: string): void {
        if (currentStatus === expectedStatus) return;
        throw new AppError(ErrorNames.CONFLICT, 409, `Niedozwolona akcja dla statusu ${currentStatus}.`);
    }

    private async ensureOrderStatusExists(
        code: string,
    ): Promise<WorkflowStatus> {
        const status =
            await warehouseOrdersRepository.findOrderStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status zamówienia magazynowego nie istnieje.',
        );
    }

    private async ensureItemStatusExists(
        code: string,
    ): Promise<WorkflowStatus> {
        const status =
            await warehouseOrdersRepository.findItemStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status pozycji magazynowej nie istnieje.',
        );
    }

    private async resolveProducts(
        input: CreateWarehouseOrderRequest,
    ): Promise<WarehouseOrderProduct[]> {
        const products = await Promise.all(
            input.items.map(async (item) => {
                const product = item.productId
                    ? await warehouseOrdersRepository.findProductById(
                          item.productId,
                      )
                    : await warehouseOrdersRepository.findProductBySkuCode(
                          item.skuCode!,
                      );

                if (product) return product;

                throw new AppError(
                    ErrorNames.RESOURCE_NOT_FOUND,
                    404,
                    item.productId
                        ? `Nie znaleziono produktu ID ${item.productId}.`
                        : `Nie znaleziono produktu SKU ${item.skuCode}.`,
                );
            }),
        );

        return products;
    }

}
