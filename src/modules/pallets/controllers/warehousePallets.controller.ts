import type { NextFunction, Request, Response } from 'express';
import {
    addWarehousePalletItemSchema,
    assignWarehousePalletSchema,
    createPalletSchema,
    finalizeWarehouseNoPalletsTransportSchema,
    finalizeWarehousePalletsTransportSchema,
    patchWarehousePalletSchema,
    patchPalletStatusSchema,
    warehouseOrderPalletIdSchema,
    warehouseOrderPalletsOrderIdSchema,
    warehousePalletItemParamsSchema,
    warehousePalletAssignmentParamsSchema,
} from '../schemas/pallets.schema.js';
import { WarehousePalletsService } from '../services/warehousePallets.service.js';
import type { DeletePalletResponse, PalletItemResponse, PalletResponse } from '../types/responses/pallets.response.types.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';

const warehousePalletsService = new WarehousePalletsService();

export class WarehousePalletsController {
    async getStatuses(req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletsOrderIdSchema.parse(req.params);
            res.json(await warehousePalletsService.getStatuses(params.id));
        } catch (error) {
            next(error);
        }
    }

    async getPallets(req: Request, res: Response<PalletResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletsOrderIdSchema.parse(req.params);
            const pallets = await warehousePalletsService.getPallets(params.id);

            res.json(pallets);
        } catch (error) {
            next(error);
        }
    }

    async getPallet(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletIdSchema.parse(req.params);
            const pallet = await warehousePalletsService.getPallet(params.id, params.palletId);

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async addPallet(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletsOrderIdSchema.parse(req.params);
            const input = createPalletSchema.parse(req.body);
            const pallet = await warehousePalletsService.addPallet(params.id, input, req.session.user, req.header('x-client-id'));

            res.status(201).json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async patchPallet(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletIdSchema.parse(req.params);
            const input = patchWarehousePalletSchema.parse(req.body);
            const pallet = await warehousePalletsService.patchPallet(params.id, params.palletId, input, req.session.user, req.header('x-client-id'));

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async patchPalletStatus(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletIdSchema.parse(req.params);
            const input = patchPalletStatusSchema.parse(req.body);
            const pallet = await warehousePalletsService.patchPalletStatus(params.id, params.palletId, input, req.session.user, req.header('x-client-id'));

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async deletePallet(req: Request, res: Response<DeletePalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletIdSchema.parse(req.params);
            const result = await warehousePalletsService.deletePallet(params.id, params.palletId, req.session.user, req.header('x-client-id'));

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async addItem(req: Request, res: Response<PalletItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletIdSchema.parse(req.params);
            const input = addWarehousePalletItemSchema.parse(req.body);
            const item = await warehousePalletsService.addItem(params.id, params.palletId, input, req.session.user, req.header('x-client-id'));

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async removeItem(req: Request, res: Response<PalletItemResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehousePalletItemParamsSchema.parse(req.params);
            const item = await warehousePalletsService.removeItem(
                params.id,
                params.palletId,
                params.itemId,
                req.session.user,
                req.header('x-client-id'),
            );

            res.json(item);
        } catch (error) {
            next(error);
        }
    }

    async assignPalletToDepartmentOrder(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletIdSchema.parse(req.params);
            const input = assignWarehousePalletSchema.parse(req.body);
            const pallet = await warehousePalletsService.assignPalletToDepartmentOrder(
                params.id,
                params.palletId,
                input.departmentOrderId,
                req.session.user,
                req.header('x-client-id'),
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async removePalletDepartmentOrderAssignment(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = warehousePalletAssignmentParamsSchema.parse(req.params);
            const pallet = await warehousePalletsService.removePalletDepartmentOrderAssignment(
                params.id,
                params.palletId,
                params.departmentOrderId,
                req.session.user,
                req.header('x-client-id'),
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async finalizePalletsTransport(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletsOrderIdSchema.parse(req.params);
            const input = finalizeWarehousePalletsTransportSchema.parse(req.body);
            const order = await warehousePalletsService.finalizePalletsTransport(params.id, input, req.session.user);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async finalizeNoPalletsTransport(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const params = warehouseOrderPalletsOrderIdSchema.parse(req.params);
            const input = finalizeWarehouseNoPalletsTransportSchema.parse(req.body);
            const order = await warehousePalletsService.finalizeNoPalletsTransport(params.id, input, req.session.user);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }
}
