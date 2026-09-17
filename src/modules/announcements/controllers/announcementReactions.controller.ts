import type { NextFunction, Request, Response } from 'express';
import {
    announcementIdSchema,
    toggleAnnouncementReactionSchema,
} from '../schemas/announcements.schema.js';
import { AnnouncementReactionsService } from '../services/announcementReactions.service.js';
import type { AnnouncementReactionResponse } from '../types/responses/announcements.response.types.js';

const announcementReactionsService = new AnnouncementReactionsService();

export class AnnouncementReactionsController {
    async toggleReaction(
        req: Request,
        res: Response<AnnouncementReactionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = announcementIdSchema.parse(req.params);
            const input = toggleAnnouncementReactionSchema.parse(req.body);
            const reaction = await announcementReactionsService.toggleReaction(
                params.id,
                input,
                req.session.user!,
            );

            res.json(reaction);
        } catch (error) {
            next(error);
        }
    }
}
