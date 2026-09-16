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
} from '../constants/warehouse.const.js';
import { toWarehouseOrderResponse } from '../mappers/warehouseOrder.mapper.js';
import {
    WarehouseOrdersRepository,
    type WarehouseOrderProduct,
    type WarehouseOrderWithDetails,
} from '../repository/warehouseOrders.repository.js';
import { WarehouseOrderImportService } from './warehouseOrderImport.service.js';
import {
    broadcastWarehouseOrderArchived,
    broadcastWarehouseOrderCreated,
    broadcastWarehouseOrderRestored,
    broadcastWarehouseOrderUpdated,
} from '../sockets/warehouseOrderSockets.js';
import type {
    CreateWarehouseOrderRequest,
    GetWarehouseOrdersQuery,
    PatchWarehouseOrderStatusRequest,
    WarehouseOrderImportRequest,
} from '../types/warehouseOrders.request.types.js';
import type { WarehouseOrderResponse } from '../types/warehouseOrders.response.types.js';
import type { WarehouseOrderImportValidationResponse } from '../types/warehouseOrderImport.types.js';
import type { UploadedFile } from '../../../types/upload.types.js';
import type { WarehouseOrderFilesUploadResponse } from '../types/warehouseOrderFiles.response.types.js';

const warehouseOrdersRepository = new WarehouseOrdersRepository();
const warehouseOrderImportService = new WarehouseOrderImportService(
    warehouseOrdersRepository,
);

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

    async getOrderStatuses(): Promise<StatusResponse[]> {
        const statuses = await warehouseOrdersRepository.findOrderStatuses();

        return statuses.map(toStatusResponse);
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

    async patchOrderStatus(
        id: number,
        input: PatchWarehouseOrderStatusRequest,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);
        const status = await this.ensureOrderStatusExists(input.status);

        if (order.workflowStatus.code === status.code) {
            return toWarehouseOrderResponse(order, true);
        }

        const updatedOrder = await warehouseOrdersRepository.updateOrderStatus({
            orderId: id,
            statusId: status.id,
            statusCode: status.code,
        });

        broadcastWarehouseOrderUpdated(updatedOrder.id, user?.id ?? null);

        return toWarehouseOrderResponse(updatedOrder, true);
    }

    async archiveOrder(
        id: number,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        await this.ensureOrderExists(id);

        const shippedStatus = await this.ensureOrderStatusExists(
            warehouseOrderStatusCodes.shipped,
        );
        const terminalShortageStatusIds =
            await warehouseOrdersRepository.findTerminalShortageStatusIds();
        const archivedOrder = await warehouseOrdersRepository.archiveOrder({
            orderId: id,
            shippedStatusId: shippedStatus.id,
            terminalShortageStatusIds,
        });

        broadcastWarehouseOrderArchived(archivedOrder.id, user?.id ?? null);

        return toWarehouseOrderResponse(archivedOrder, true);
    }

    async restoreOrder(
        id: number,
        user: AppUser | null,
    ): Promise<WarehouseOrderResponse> {
        const order = await this.ensureOrderExists(id);

        const activeStatus = await this.ensureOrderStatusExists(
            warehouseOrderStatusCodes.new,
        );
        const terminalShortageStatusIds =
            await warehouseOrdersRepository.findTerminalShortageStatusIds();
        const restoredOrder = await warehouseOrdersRepository.restoreOrder({
            orderId: id,
            archivedAt: order.archivedAt,
            activeStatusId: activeStatus.id,
            terminalShortageStatusIds,
        });

        broadcastWarehouseOrderRestored(restoredOrder.id, user?.id ?? null);

        return toWarehouseOrderResponse(restoredOrder, true);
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
