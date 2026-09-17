import type { NextFunction, Request, Response } from 'express';
import {
    addAnnouncementCommentSchema,
    announcementIdSchema,
} from '../schemas/announcements.schema.js';
import { AnnouncementCommentsService } from '../services/announcementComments.service.js';
import type { AnnouncementCommentResponse } from '../types/responses/announcements.response.types.js';

const announcementCommentsService = new AnnouncementCommentsService();

export class AnnouncementCommentsController {
    async addComment(
        req: Request,
        res: Response<AnnouncementCommentResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = announcementIdSchema.parse(req.params);
            const input = addAnnouncementCommentSchema.parse(req.body);
            const comment = await announcementCommentsService.addComment(
                params.id,
                input,
                req.session.user!,
            );

            res.status(201).json(comment);
        } catch (error) {
            next(error);
        }
    }
}
