import type { WorkflowStatus } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import { toOrderItemResponse } from '../mappers/orderItem.mapper.js';
import { OrderItemsRepository } from '../repository/orderItems.repository.js';
import {
    broadcastOrderItemCreated,
    broadcastOrderItemDeleted,
    broadcastOrderItemUpdated,
} from '../sockets/orderItemSockets.js';
import type {
    CreateOrderItemRequest,
    GetOrderItemStatusesQuery,
    PatchOrderItemRequest,
} from '../types/orderItems.request.types.js';
import type { OrderItemResponse } from '../types/orderItems.response.types.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';

const orderItemsRepository = new OrderItemsRepository();

export class OrderItemsService {
    async getItems(orderId: number): Promise<OrderItemResponse[]> {
        await this.ensureOrderExists(orderId);

        const items = await orderItemsRepository.findItems(orderId);

        return items.map(toOrderItemResponse);
    }

    async getStatuses(query: GetOrderItemStatusesQuery): Promise<StatusResponse[]> {
        const statuses = await orderItemsRepository.findStatuses(query);

        return statuses.map(toStatusResponse);
    }

    async getLaserStatuses(): Promise<StatusResponse[]> {
        const statuses = await orderItemsRepository.findLaserStatuses();

        return statuses.map(toStatusResponse);
    }

    async addItem(orderId: number, input: CreateOrderItemRequest, user: AppUser): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        await this.ensureProductMatchesOrderDepartment(input.productId, order.departmentId);
        if (input.laserId) {
            await this.ensureLaserExists(input.laserId);
        }

        const status = await this.ensureStatusExists(input.status, order.departmentId);
        const laserStatus = await this.ensureLaserStatusExists(input.laserStatus);
        const item = await orderItemsRepository.createItem(
            orderId,
            input,
            status.id,
            laserStatus.id,
            input.finishedAt ? user.id : null,
        );

        broadcastOrderItemCreated(orderId, item.id, user.id);

        return toOrderItemResponse(item);
    }

    async patchItem(
        orderId: number,
        itemId: number,
        input: PatchOrderItemRequest,
        user: AppUser,
    ): Promise<OrderItemResponse> {
        const order = await this.ensureOrderExists(orderId);
        await this.ensureItemExists(orderId, itemId);

        if (input.productId) {
            await this.ensureProductMatchesOrderDepartment(input.productId, order.departmentId);
        }

        if (input.laserId) {
            await this.ensureLaserExists(input.laserId);
        }

        const status = input.status
            ? await this.ensureStatusExists(input.status, order.departmentId)
            : null;
        const laserStatus = input.laserStatus
            ? await this.ensureLaserStatusExists(input.laserStatus)
            : null;
        const item = await orderItemsRepository.updateItem(orderId, itemId, {
            ...input,
            statusId: status?.id,
            laserStatusId: laserStatus?.id,
            finishedById: input.finishedAt === undefined ? undefined : input.finishedAt ? user.id : null,
        });

        broadcastOrderItemUpdated(orderId, item.id, user.id);

        return toOrderItemResponse(item);
    }

    async deleteItem(orderId: number, itemId: number, user: AppUser): Promise<void> {
        await this.ensureOrderExists(orderId);
        await this.ensureItemExists(orderId, itemId);
        await orderItemsRepository.deleteItem(orderId, itemId);

        broadcastOrderItemDeleted(orderId, itemId, user.id);
    }

    private async ensureOrderExists(orderId: number): Promise<{ departmentId: number }> {
        const order = await orderItemsRepository.findOrderDepartmentId(orderId);
        if (order) return order;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Zamówienie nie istnieje.',
        );
    }

    private async ensureItemExists(orderId: number, itemId: number) {
        const item = await orderItemsRepository.findItemById(orderId, itemId);
        if (item) return item;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Pozycja zamówienia nie istnieje.',
        );
    }

    private async ensureProductMatchesOrderDepartment(productId: number, departmentId: number): Promise<void> {
        const product = await orderItemsRepository.findProductById(productId);
        if (!product) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Produkt nie istnieje.',
            );
        }

        if (product.departmentId === departmentId) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Produkt nie należy do działu zamówienia.',
        );
    }

    private async ensureLaserExists(id: number): Promise<void> {
        const exists = await orderItemsRepository.laserExists(id);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Laser nie istnieje.',
        );
    }

    private async ensureStatusExists(code: string, departmentId: number): Promise<WorkflowStatus> {
        const status = await orderItemsRepository.findStatusByCode(code, departmentId);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status pozycji zamówienia nie istnieje.',
        );
    }

    private async ensureLaserStatusExists(code: string): Promise<WorkflowStatus> {
        const status = await orderItemsRepository.findLaserStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status lasera nie istnieje.',
        );
    }
}
