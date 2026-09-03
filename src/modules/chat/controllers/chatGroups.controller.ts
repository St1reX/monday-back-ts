import type { NextFunction, Request, Response } from 'express';
import {
    chatGroupParamsSchema,
    chatHistoryQuerySchema,
    createChatGroupSchema,
    createGroupMessageSchema,
    patchChatGroupSchema,
} from '../schemas/chat.schema.js';
import { ChatGroupsService } from '../services/chatGroups.service.js';
import type {
    ChatActionResponse,
    ChatGroupMessageResponse,
    ChatGroupResponse,
    ChatUnreadCountsResponse,
} from '../types/chat.response.types.js';

const chatGroupsService = new ChatGroupsService();

export class ChatGroupsController {
    async getGroups(
        req: Request,
        res: Response<ChatGroupResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const groups = await chatGroupsService.getGroups(req.session.user!);

            res.json(groups);
        } catch (error) {
            next(error);
        }
    }

    async createGroup(
        req: Request,
        res: Response<ChatGroupResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createChatGroupSchema.parse(req.body);
            const group = await chatGroupsService.createGroup(input, req.session.user!);

            res.status(201).json(group);
        } catch (error) {
            next(error);
        }
    }

    async patchGroup(
        req: Request,
        res: Response<ChatGroupResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = chatGroupParamsSchema.parse(req.params);
            const input = patchChatGroupSchema.parse(req.body);
            const group = await chatGroupsService.patchGroup(params.id, input, req.session.user!);

            res.json(group);
        } catch (error) {
            next(error);
        }
    }

    async deleteGroup(
        req: Request,
        res: Response<ChatActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = chatGroupParamsSchema.parse(req.params);
            const response = await chatGroupsService.deleteGroup(params.id, req.session.user!);

            res.json(response);
        } catch (error) {
            next(error);
        }
    }

    async getMessages(
        req: Request,
        res: Response<ChatGroupMessageResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = chatGroupParamsSchema.parse(req.params);
            const query = chatHistoryQuerySchema.parse(req.query);
            const messages = await chatGroupsService.getGroupMessages(params.id, query, req.session.user!);

            res.json(messages);
        } catch (error) {
            next(error);
        }
    }

    async createMessage(
        req: Request,
        res: Response<ChatGroupMessageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = chatGroupParamsSchema.parse(req.params);
            const input = createGroupMessageSchema.parse(req.body);
            const message = await chatGroupsService.createGroupMessage(params.id, input, req.session.user!);

            res.status(201).json(message);
        } catch (error) {
            next(error);
        }
    }

    async markGroupRead(
        req: Request,
        res: Response<ChatActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = chatGroupParamsSchema.parse(req.params);

            await chatGroupsService.markGroupRead(params.id, req.session.user!);

            res.json({ message: 'Chat group successfully marked as read.' });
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
            const counts = await chatGroupsService.getUnreadCounts(req.session.user!);

            res.json(counts);
        } catch (error) {
            next(error);
        }
    }

    async clearHistory(
        req: Request,
        res: Response<ChatActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = chatGroupParamsSchema.parse(req.params);
            const response = await chatGroupsService.clearGroupHistory(params.id, req.session.user!);

            res.json(response);
        } catch (error) {
            next(error);
        }
    }
}
