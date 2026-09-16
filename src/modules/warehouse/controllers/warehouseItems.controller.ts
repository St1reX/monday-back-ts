import type { NextFunction, Request, Response } from 'express';
import {
    addWarehouseErrorItemToPalletSchema,
    collectWarehouseItemSchema,
    reportWarehouseItemProblemSchema,
    sendWarehouseErrorItemToDepartmentSchema,
    warehouseItemParamsSchema,
} from '../schemas/warehouseItems.schema.js';
import { WarehouseItemsService } from '../services/warehouseItems.service.js';
import type {
    DeleteWarehouseErrorItemResponse,
    SendWarehouseErrorItemToDepartmentResponse,
} from '../types/warehouseItems.response.types.js';
import type { WarehouseOrderItemResponse } from '../types/warehouseOrders.response.types.js';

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
            const item = await warehouseItemsService.collectItem(params.id, params.itemId, input, req.session.user?.id ?? null);

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async uncollectItem(req: Request, res: Response<WarehouseOrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const item = await warehouseItemsService.uncollectItem(params.id, params.itemId, req.session.user?.id ?? null);
            res.json(item);
        } catch (error) { next(error); }
    }

    async reportProblem(req: Request, res: Response<WarehouseOrderItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const input = reportWarehouseItemProblemSchema.parse(req.body);
            const item = await warehouseItemsService.reportProblem(params.id, params.itemId, input, req.session.user?.id ?? null);
            res.json(item);
        } catch (error) { next(error); }
    }

    async deleteErrorItem(
        req: Request,
        res: Response<DeleteWarehouseErrorItemResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = warehouseItemParamsSchema.parse(req.params);
            const result = await warehouseItemsService.deleteErrorItem(params.id, params.itemId, req.session.user?.id ?? null);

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
            const result = await warehouseItemsService.sendErrorItemToDepartment(params.id, params.itemId, input, req.session.user?.id ?? null);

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
            const item = await warehouseItemsService.addErrorItemToPallet(params.id, params.itemId, input, req.session.user?.id ?? null);

            res.json(item);
        } catch (error) {
            next(error);
        }
    }
}
