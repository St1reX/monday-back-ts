import type { NextFunction, Request, Response } from 'express';
import {
    announcementIdSchema,
    announcementSchema,
} from '../schemas/announcements.schema.js';
import { AnnouncementsService } from '../services/announcements.service.js';
import type {
    AnnouncementActionResponse,
    AnnouncementMarkAllReadResponse,
    AnnouncementResponse,
    AnnouncementStatsResponse,
    AnnouncementTargetResponse,
    AnnouncementUnreadCountResponse,
} from '../types/responses/announcements.response.types.js';

const announcementsService = new AnnouncementsService();

export class AnnouncementsController {
    async getTargets(
        _req: Request,
        res: Response<AnnouncementTargetResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const targets = await announcementsService.getTargets();

            res.json(targets);
        } catch (error) {
            next(error);
        }
    }

    async getAnnouncements(
        req: Request,
        res: Response<AnnouncementResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const announcements = await announcementsService.getAnnouncements(req.session.user!);

            res.json(announcements);
        } catch (error) {
            next(error);
        }
    }

    async getUnreadCount(
        req: Request,
        res: Response<AnnouncementUnreadCountResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const unreadCount = await announcementsService.getUnreadCount(req.session.user!);

            res.json(unreadCount);
        } catch (error) {
            next(error);
        }
    }

    async getUnreadAnnouncements(
        req: Request,
        res: Response<AnnouncementResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const announcements = await announcementsService.getUnreadAnnouncements(req.session.user!);

            res.json(announcements);
        } catch (error) {
            next(error);
        }
    }

    async createAnnouncement(
        req: Request,
        res: Response<AnnouncementResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = announcementSchema.parse(req.body);
            const announcement = await announcementsService.createAnnouncement(input, req.session.user!);

            res.status(201).json(announcement);
        } catch (error) {
            next(error);
        }
    }

    async updateAnnouncement(
        req: Request,
        res: Response<AnnouncementResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = announcementIdSchema.parse(req.params);
            const input = announcementSchema.parse(req.body);
            const announcement = await announcementsService.updateAnnouncement(params.id, input);

            res.json(announcement);
        } catch (error) {
            next(error);
        }
    }

    async deleteAnnouncement(
        req: Request,
        res: Response<AnnouncementActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = announcementIdSchema.parse(req.params);

            await announcementsService.deleteAnnouncement(params.id);

            res.json({ message: 'Announcement successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async markAsRead(
        req: Request,
        res: Response<AnnouncementActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = announcementIdSchema.parse(req.params);

            await announcementsService.markAsRead(params.id, req.session.user!);

            res.json({ message: 'Announcement successfully marked as read.' });
        } catch (error) {
            next(error);
        }
    }

    async markAllAsRead(
        req: Request,
        res: Response<AnnouncementMarkAllReadResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const result = await announcementsService.markAllAsRead(req.session.user!);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async getAnnouncementStats(
        req: Request,
        res: Response<AnnouncementStatsResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = announcementIdSchema.parse(req.params);
            const stats = await announcementsService.getAnnouncementStats(params.id);

            res.json(stats);
        } catch (error) {
            next(error);
        }
    }
}
