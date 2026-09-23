import type { NextFunction, Request, Response } from 'express';
import {
    addWarehouseErrorItemToPalletSchema,
    collectWarehouseItemSchema,
    sendWarehouseErrorItemToDepartmentSchema,
    warehouseItemParamsSchema,
} from '../schemas/warehouseItems.schema.js';
import { WarehouseItemsService } from '../services/warehouseItems.service.js';
import type {
    DeleteWarehouseItemResponse,
    SendWarehouseErrorItemToDepartmentResponse,
} from '../types/responses/warehouseItems.response.types.js';
import type { WarehouseOrderItemResponse } from '../types/responses/warehouseOrders.response.types.js';

const warehouseItemsService = new WarehouseItemsService();

export class WarehouseItemsController {
    async collectItem(
        req: Request,
        res: Response<WarehouseOrderItemResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const input = collectWarehouseItemSchema.parse(req.body);
            const item = await warehouseItemsService.collectItem(params.id, params.itemId, input);

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async uncollectItem(req: Request, res: Response<WarehouseOrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const item = await warehouseItemsService.uncollectItem(params.id, params.itemId);
            res.json(item);
        } catch (error) { next(error); }
    }

    async deleteItem(
        req: Request,
        res: Response<DeleteWarehouseItemResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const result = await warehouseItemsService.deleteItem(
                params.id,
                params.itemId,
                req.session.user,
                req.header('x-client-id') || undefined,
            );

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async sendErrorItemToDepartment(
        req: Request,
        res: Response<SendWarehouseErrorItemToDepartmentResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const input = sendWarehouseErrorItemToDepartmentSchema.parse(req.body);
            const result = await warehouseItemsService.sendErrorItemToDepartment(params.id, params.itemId, input);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async addErrorItemToPallet(
        req: Request,
        res: Response<WarehouseOrderItemResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const input = addWarehouseErrorItemToPalletSchema.parse(req.body);
            const item = await warehouseItemsService.addErrorItemToPallet(params.id, params.itemId, input);

            res.json(item);
        } catch (error) {
            next(error);
        }
    }
}
