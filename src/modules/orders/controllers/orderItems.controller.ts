import type { NextFunction, Request, Response } from 'express';
import {
    createOrderItemSchema,
    getOrderItemStatusesQuerySchema,
    orderItemsBatchQuerySchema,
    orderItemIdSchema,
    orderItemsOrderIdSchema,
    patchOrderItemLaserStatusSchema,
    patchOrderItemStatusSchema,
    patchOrderItemSchema,
} from '../schemas/orderItems.schema.js';
import { OrderItemsService } from '../services/orderItems.service.js';
import type {
    DeleteOrderItemResponse,
    OrderItemsByOrderResponse,
    OrderItemResponse,
} from '../types/responses/orderItems.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const orderItemsService = new OrderItemsService();

export class OrderItemsController {
    async getItems(req: Request, res: Response<OrderItemResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemsOrderIdSchema.parse(req.params);
            const items = await orderItemsService.getItems(params.orderId);

            res.json(items);
        } catch (error) {
            next(error);
        }
    }

    async getItemsBatch(req: Request, res: Response<OrderItemsByOrderResponse>, next: NextFunction): Promise<void> {
        try {
            const query = orderItemsBatchQuerySchema.parse(req.query);
            const items = await orderItemsService.getItemsByOrderIds(query.orderIds);

            res.json(items);
        } catch (error) {
            next(error);
        }
    }

    async getStatuses(req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getOrderItemStatusesQuerySchema.parse(req.query);
            const statuses = await orderItemsService.getStatuses(query);

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async getLaserStatuses(_req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            const statuses = await orderItemsService.getLaserStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async addItem(req: Request, res: Response<OrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemsOrderIdSchema.parse(req.params);
            const input = createOrderItemSchema.parse(req.body);
            const item = await orderItemsService.addItem(
                params.orderId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.status(201).json(item);
        } catch (error) {
            next(error);
        }
    }

    async patchItem(req: Request, res: Response<OrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemIdSchema.parse(req.params);
            const input = patchOrderItemSchema.parse(req.body);
            const item = await orderItemsService.patchItem(
                params.orderId,
                params.itemId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async patchItemStatus(req: Request, res: Response<OrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemIdSchema.parse(req.params);
            const input = patchOrderItemStatusSchema.parse(req.body);
            const item = await orderItemsService.patchItemStatus(
                params.orderId,
                params.itemId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async patchItemLaserStatus(req: Request, res: Response<OrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemIdSchema.parse(req.params);
            const input = patchOrderItemLaserStatusSchema.parse(req.body);
            const item = await orderItemsService.patchItemLaserStatus(
                params.orderId,
                params.itemId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async deleteItem(req: Request, res: Response<DeleteOrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemIdSchema.parse(req.params);

            await orderItemsService.deleteItem(
                params.orderId,
                params.itemId,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json({ message: 'Order item successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
