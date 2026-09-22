import type { NextFunction, Request, Response } from 'express';
import {
    assignCuttingPalletItemSchema,
    createCuttingPalletSchema,
    cuttingPalletItemParamsSchema,
    cuttingPalletOrderParamsSchema,
    cuttingPalletParamsSchema,
} from '../schemas/cuttingPallets.schema.js';
import { CuttingPalletsService } from '../services/cuttingPallets.service.js';
import type {
    CuttingPalletItemUpdateResponse,
    CuttingPalletResponse,
} from '../types/responses/cuttingPallets.response.types.js';

const cuttingPalletsService = new CuttingPalletsService();

export class CuttingPalletsController {
    async getPallets(req: Request, res: Response<CuttingPalletResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = cuttingPalletOrderParamsSchema.parse(req.params);
            res.json(await cuttingPalletsService.getPallets(params.orderId, req.session.user!));
        } catch (error) {
            next(error);
        }
    }

    async createPallet(req: Request, res: Response<CuttingPalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = cuttingPalletOrderParamsSchema.parse(req.params);
            const input = createCuttingPalletSchema.parse(req.body);
            const pallet = await cuttingPalletsService.createPallet(
                params.orderId,
                input,
                req.session.user!,
                req.header('x-client-id'),
            );

            res.status(201).json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async deletePallet(req: Request, res: Response<{ message: string }>, next: NextFunction): Promise<void> {
        try {
            const params = cuttingPalletParamsSchema.parse(req.params);
            await cuttingPalletsService.deletePallet(
                params.orderId,
                params.cuttingPalletId,
                req.session.user!,
                req.header('x-client-id'),
            );

            res.json({ message: 'Paleta cięcia została usunięta.' });
        } catch (error) {
            next(error);
        }
    }

    async assignItem(
        req: Request,
        res: Response<CuttingPalletItemUpdateResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = cuttingPalletItemParamsSchema.parse(req.params);
            const input = assignCuttingPalletItemSchema.parse(req.body);
            const item = await cuttingPalletsService.assignItem(
                params.orderId,
                params.itemId,
                input,
                req.session.user!,
                req.header('x-client-id'),
            );

            res.json(item);
        } catch (error) {
            next(error);
        }
    }
}
