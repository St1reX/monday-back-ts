import type { NextFunction, Request, Response } from 'express';
import {
    assignOrderItemPalletSchema,
    assignOrderPalletItemsSchema,
    createPalletSchema,
    importOrderPalletSchema,
    orderItemPalletParamsSchema,
    orderPalletIdSchema,
    orderPalletsOrderIdSchema,
    patchPalletSchema,
    patchPalletStatusSchema,
} from '../schemas/pallets.schema.js';
import { OrderPalletsService } from '../services/orderPallets.service.js';
import type { DeletePalletResponse, PalletResponse } from '../types/responses/pallets.response.types.js';

const orderPalletsService = new OrderPalletsService();

export class OrderPalletsController {
    async getPallets(req: Request, res: Response<PalletResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletsOrderIdSchema.parse(req.params);
            const pallets = await orderPalletsService.getPallets(params.orderId);

            res.json(pallets);
        } catch (error) {
            next(error);
        }
    }

    async getImportablePallets(req: Request, res: Response<PalletResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletsOrderIdSchema.parse(req.params);
            const pallets = await orderPalletsService.getImportablePallets(params.orderId);

            res.json(pallets);
        } catch (error) {
            next(error);
        }
    }

    async addPallet(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletsOrderIdSchema.parse(req.params);
            const input = createPalletSchema.parse(req.body);
            const pallet = await orderPalletsService.addPallet(
                params.orderId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.status(201).json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async patchPallet(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const input = patchPalletSchema.parse(req.body);
            const pallet = await orderPalletsService.patchPallet(
                params.orderId,
                params.palletId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async patchPalletStatus(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const input = patchPalletStatusSchema.parse(req.body);
            const pallet = await orderPalletsService.patchPalletStatus(
                params.orderId,
                params.palletId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async markPalletReady(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const pallet = await orderPalletsService.markPalletReady(
                params.orderId,
                params.palletId,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async setPalletItems(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const input = assignOrderPalletItemsSchema.parse(req.body);
            const pallet = await orderPalletsService.setPalletItems(
                params.orderId,
                params.palletId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async importPallet(req: Request, res: Response<PalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletsOrderIdSchema.parse(req.params);
            const input = importOrderPalletSchema.parse(req.body);
            const pallet = await orderPalletsService.importPallet(
                params.orderId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async deletePallet(req: Request, res: Response<DeletePalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);

            await orderPalletsService.deletePallet(
                params.orderId,
                params.palletId,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.json({ message: 'Paleta została usunięta.' });
        } catch (error) {
            next(error);
        }
    }

    async assignItemPallet(req: Request, res: Response<void>, next: NextFunction): Promise<void> {
        try {
            const params = orderItemPalletParamsSchema.parse(req.params);
            const input = assignOrderItemPalletSchema.parse(req.body);

            await orderPalletsService.assignItemPallet(
                params.orderId,
                params.itemId,
                input,
                req.session.user!,
                req.header('x-client-id') || undefined,
            );

            res.sendStatus(204);
        } catch (error) {
            next(error);
        }
    }
}
