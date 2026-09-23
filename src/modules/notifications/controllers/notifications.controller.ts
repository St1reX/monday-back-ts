import type { NextFunction, Request, Response } from 'express';
import { notificationIdSchema } from '../schemas/notifications.schema.js';
import { NotificationsService } from '../services/notifications.service.js';
import type { NotificationActionResponse, NotificationMarkAllReadResponse, NotificationResponse } from '../types/responses/notifications.response.types.js';

const notificationsService = new NotificationsService();

export class NotificationsController {
    async getUnreadNotifications(req: Request, res: Response<NotificationResponse[]>, next: NextFunction): Promise<void> {
        try { res.json(await notificationsService.getUnreadNotifications(req.session.user!)); } catch (error) { next(error); }
    }
    async markAsRead(req: Request, res: Response<NotificationActionResponse>, next: NextFunction): Promise<void> {
        try { const { id } = notificationIdSchema.parse(req.params); await notificationsService.markAsRead(id, req.session.user!); res.json({ message: 'Notification successfully marked as read.' }); } catch (error) { next(error); }
    }
    async markAllAsRead(req: Request, res: Response<NotificationMarkAllReadResponse>, next: NextFunction): Promise<void> {
        try { res.json(await notificationsService.markAllAsRead(req.session.user!)); } catch (error) { next(error); }
    }
}
