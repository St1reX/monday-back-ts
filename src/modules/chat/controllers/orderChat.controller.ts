import type { NextFunction, Request, Response } from 'express';
import {
    chatHistoryQuerySchema,
    chatOrdersQuerySchema,
    createOrderMessageSchema,
    orderChatMessageParamsSchema,
    orderChatParamsSchema,
} from '../schemas/chat.schema.js';
import { OrderChatService } from '../services/orderChat.service.js';
import type {
    ChatActionResponse,
    ChatOrderMessageResponse,
    ChatOrderResponse,
    ChatUnreadCountsResponse,
} from '../types/responses/chat.response.types.js';

const orderChatService = new OrderChatService();

export class OrderChatController {
    async getOrders(
        req: Request,
        res: Response<ChatOrderResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = chatOrdersQuerySchema.parse(req.query);
            const orders = await orderChatService.getOrders(query);

            res.json(orders);
        } catch (error) {
            next(error);
        }
    }

    async getMessages(
        req: Request,
        res: Response<ChatOrderMessageResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = orderChatParamsSchema.parse(req.params);
            const query = chatHistoryQuerySchema.parse(req.query);
            const messages = await orderChatService.getMessages(params.orderId, query, req.session.user!);

            res.json(messages);
        } catch (error) {
            next(error);
        }
    }

    async createMessage(
        req: Request,
        res: Response<ChatOrderMessageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = orderChatParamsSchema.parse(req.params);
            const input = createOrderMessageSchema.parse(req.body);
            const message = await orderChatService.createMessage(params.orderId, input, req.session.user!);

            res.status(201).json(message);
        } catch (error) {
            next(error);
        }
    }

    async markAsRead(
        req: Request,
        res: Response<ChatActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = orderChatParamsSchema.parse(req.params);

            await orderChatService.markAsRead(params.orderId, req.session.user!);

            res.json({ message: 'Order chat successfully marked as read.' });
        } catch (error) {
            next(error);
        }
    }

    async notifyTyping(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const params = orderChatParamsSchema.parse(req.params);
            await orderChatService.notifyTyping(params.orderId, req.session.user!);

            res.sendStatus(204);
        } catch (error) {
            next(error);
        }
    }

    async deleteMessage(
        req: Request,
        res: Response<ChatOrderMessageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = orderChatMessageParamsSchema.parse(req.params);
            const message = await orderChatService.deleteMessage(
                params.orderId,
                params.messageId,
                req.session.user!,
            );

            res.json(message);
        } catch (error) {
            next(error);
        }
    }

    async getUnreadCounts(
        req: Request,
        res: Response<ChatUnreadCountsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const counts = await orderChatService.getUnreadCounts(req.session.user!);

            res.json(counts);
        } catch (error) {
            next(error);
        }
    }
}
