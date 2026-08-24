import type { NextFunction, Request, Response } from 'express';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import {
    createWarehouseOrderSchema,
    getWarehouseOrdersQuerySchema,
    patchWarehouseOrderStatusSchema,
    warehouseOrderIdSchema,
} from '../schemas/warehouseOrders.schema.js';
import { WarehouseOrdersService } from '../services/warehouseOrders.service.js';
import type { WarehouseOrderResponse } from '../types/warehouseOrders.response.types.js';

const warehouseOrdersService = new WarehouseOrdersService();

export class WarehouseOrdersController {
    async getOrders(
        req: Request,
        res: Response<WarehouseOrderResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getWarehouseOrdersQuerySchema.parse(req.query);
            const orders = await warehouseOrdersService.getOrders(query);

            res.json(orders);
        } catch (error) {
            next(error);
        }
    }

    async getOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.getOrder(params.id);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async getOrderStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await warehouseOrdersService.getOrderStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async getItemStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await warehouseOrdersService.getItemStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async createOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createWarehouseOrderSchema.parse(req.body);
            const order = await warehouseOrdersService.createOrder(input, req.session.user ?? null);

            res.status(201).json(order);
        } catch (error) {
            next(error);
        }
    }

    async patchOrderStatus(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const input = patchWarehouseOrderStatusSchema.parse(req.body);
            const order = await warehouseOrdersService.patchOrderStatus(params.id, input, req.session.user ?? null);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async archiveOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.archiveOrder(params.id, req.session.user ?? null);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async restoreOrder(
        req: Request,
        res: Response<WarehouseOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseOrderIdSchema.parse(req.params);
            const order = await warehouseOrdersService.restoreOrder(params.id, req.session.user ?? null);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }
}
