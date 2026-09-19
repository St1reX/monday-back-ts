import type { NextFunction, Request, Response } from 'express';
import { ZipArchive } from 'archiver';
import {
    createOrderSchema,
    getOrdersQuerySchema,
    orderIdSchema,
    patchOrderMenuSchema,
    patchOrderSchema,
} from '../schemas/orders.schema.js';
import { OrdersService } from '../services/orders.service.js';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import type {
    DeleteOrderResponse,
    OrderContractorResponse,
    OrderResponse,
} from '../types/responses/orders.response.types.js';

const ordersService = new OrdersService();

export class OrdersController {
    async getOrders(req: Request, res: Response<OrderResponse[]>, next: NextFunction): Promise<void> {
        try {
            const query = getOrdersQuerySchema.parse(req.query);
            const orders = await ordersService.getOrders(query);

            res.json(orders);
        } catch (error) {
            next(error);
        }
    }

    async getOrder(req: Request, res: Response<OrderResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);
            const order = await ordersService.getOrder(params.id);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async downloadOrderDxfArchive(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);
            const archiveInfo = await ordersService.getOrderDxfArchive(params.id);
            if (!archiveInfo) {
                res.sendStatus(204);
                return;
            }

            const archive = new ZipArchive({ zlib: { level: 9 } });
            archive.on('error', next);
            res.attachment(archiveInfo.archiveName);
            archive.pipe(res);

            archiveInfo.files.forEach((file) => {
                archive.file(file.filePath, { name: file.archiveName });
            });

            await archive.finalize();
        } catch (error) {
            next(error);
        }
    }

    async getStatuses(_req: Request, res: Response<StatusResponse[]>, next: NextFunction): Promise<void> {
        try {
            const statuses = await ordersService.getStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async getContractors(_req: Request, res: Response<OrderContractorResponse[]>, next: NextFunction): Promise<void> {
        try {
            const contractors = await ordersService.getContractors();

            res.json(contractors);
        } catch (error) {
            next(error);
        }
    }

    async createOrder(req: Request, res: Response<OrderResponse>, next: NextFunction): Promise<void> {
        try {
            const input = createOrderSchema.parse(req.body);
            const order = await ordersService.createOrder(input, req.session.user!);

            res.status(201).json(order);
        } catch (error) {
            next(error);
        }
    }

    async patchOrder(req: Request, res: Response<OrderResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);
            const input = patchOrderSchema.parse(req.body);
            const order = await ordersService.patchOrder(params.id, input, req.session.user!);

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async patchOrderFromMenu(req: Request, res: Response<OrderResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);
            const input = patchOrderMenuSchema.parse(req.body);
            const order = await ordersService.patchOrderFromMenu(
                params.id,
                input,
                req.session.user!,
                req.header('x-client-id'),
            );

            res.json(order);
        } catch (error) {
            next(error);
        }
    }

    async deleteOrder(req: Request, res: Response<DeleteOrderResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);

            await ordersService.deleteOrder(params.id, req.session.user!);

            res.json({ message: 'Order successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async deleteOrderPermanently(
        req: Request,
        res: Response<DeleteOrderResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);

            await ordersService.deleteOrderPermanently(params.id, req.session.user!);

            res.json({ message: 'Order permanently deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async markReadyForWarehouse(req: Request, res: Response<OrderResponse>, next: NextFunction): Promise<void> {
        try {
            const params = orderIdSchema.parse(req.params);
            const order = await ordersService.markReadyForWarehouse(params.id, req.session.user!, req.header('x-client-id'));

            res.json(order);
        } catch (error) {
            next(error);
        }
    }
}
