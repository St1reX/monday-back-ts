import type { NextFunction, Request, Response } from 'express';
import {
    chatHistoryQuerySchema,
    createPrivateMessageSchema,
    privateChatParamsSchema,
} from '../schemas/chat.schema.js';
import { ChatService } from '../services/chat.service.js';
import type {
    ChatActionResponse,
    ChatUnreadCountsResponse,
    ChatUserResponse,
    PrivateChatMessageResponse,
} from '../types/responses/chat.response.types.js';

const chatService = new ChatService();

export class ChatController {
    async getUsers(
        _req: Request,
        res: Response<ChatUserResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const users = await chatService.getUsers();

            res.json(users);
        } catch (error) {
            next(error);
        }
    }

    async getPrivateMessages(
        req: Request,
        res: Response<PrivateChatMessageResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = privateChatParamsSchema.parse(req.params);
            const query = chatHistoryQuerySchema.parse(req.query);
            const messages = await chatService.getPrivateMessages(params.partnerId, query, req.session.user!);

            res.json(messages);
        } catch (error) {
            next(error);
        }
    }

    async createPrivateMessage(
        req: Request,
        res: Response<PrivateChatMessageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = privateChatParamsSchema.parse(req.params);
            const input = createPrivateMessageSchema.parse(req.body);
            const message = await chatService.createPrivateMessage(params.partnerId, input, req.session.user!);

            res.status(201).json(message);
        } catch (error) {
            next(error);
        }
    }

    async markPrivateConversationRead(
        req: Request,
        res: Response<ChatActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = privateChatParamsSchema.parse(req.params);

            await chatService.markPrivateConversationRead(params.partnerId, req.session.user!);

            res.json({ message: 'Private conversation successfully marked as read.' });
        } catch (error) {
            next(error);
        }
    }

    async getPrivateUnreadCounts(
        req: Request,
        res: Response<ChatUnreadCountsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const counts = await chatService.getPrivateUnreadCounts(req.session.user!);

            res.json(counts);
        } catch (error) {
            next(error);
        }
    }
}
