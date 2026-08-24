import type { NextFunction, Request, Response } from 'express';
import {
    assignOrderItemPalletSchema,
    createOrderPalletSchema,
    orderPalletIdSchema,
    orderPalletsOrderIdSchema,
    patchOrderPalletSchema,
    patchOrderPalletStatusSchema,
    setOrderItemPalletSchema,
} from '../schemas/orderPallets.schema.js';
import { OrderPalletsService } from '../services/orderPallets.service.js';
import type {
    DeleteOrderPalletResponse,
    OrderPalletResponse,
} from '../types/orderPallets.response.types.js';

const orderPalletsService = new OrderPalletsService();

export class OrderPalletsController {
    async getPallets(req: Request, res: Response<OrderPalletResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletsOrderIdSchema.parse(req.params);
            const pallets = await orderPalletsService.getPallets(params.orderId);

            res.json(pallets);
        } catch (error) {
            next(error);
        }
    }

    async addPallet(req: Request, res: Response<OrderPalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletsOrderIdSchema.parse(req.params);
            const input = createOrderPalletSchema.parse(req.body);
            const pallet = await orderPalletsService.addPallet(params.orderId, input, req.session.user!);

            res.status(201).json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async patchPallet(req: Request, res: Response<OrderPalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const input = patchOrderPalletSchema.parse(req.body);
            const pallet = await orderPalletsService.patchPallet(params.orderId, params.palletId, input, req.session.user!);

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async patchPalletStatus(req: Request, res: Response<OrderPalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const input = patchOrderPalletStatusSchema.parse(req.body);
            const pallet = await orderPalletsService.patchPalletStatus(
                params.orderId,
                params.palletId,
                input,
                req.session.user!,
            );

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async markPalletReady(req: Request, res: Response<OrderPalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);
            const pallet = await orderPalletsService.markPalletReady(params.orderId, params.palletId, req.session.user!);

            res.json(pallet);
        } catch (error) {
            next(error);
        }
    }

    async deletePallet(req: Request, res: Response<DeleteOrderPalletResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderPalletIdSchema.parse(req.params);

            await orderPalletsService.deletePallet(params.orderId, params.palletId, req.session.user!);

            res.json({ message: 'Order pallet successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async assignItemPallet(req: Request, res: Response<void>, next: NextFunction): Promise<void> {
        try {
            const params = setOrderItemPalletSchema.parse(req.params);
            const input = assignOrderItemPalletSchema.parse(req.body);

            await orderPalletsService.assignItemPallet(params.orderId, params.itemId, input, req.session.user!);

            res.sendStatus(204);
        } catch (error) {
            next(error);
        }
    }
}
