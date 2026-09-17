import type { NextFunction, Request, Response } from 'express';
import {
    notificationIdSchema,
    notificationSchema,
    patchNotificationSchema,
} from '../schemas/notifications.schema.js';
import { NotificationsService } from '../services/notifications.service.js';
import type {
    NotificationActionResponse,
    NotificationMarkAllReadResponse,
    NotificationResponse,
    NotificationUnreadCountResponse,
} from '../types/responses/notifications.response.types.js';

const notificationsService = new NotificationsService();

export class NotificationsController {
    async getNotifications(
        req: Request,
        res: Response<NotificationResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const notifications = await notificationsService.getNotifications(req.session.user!);

            res.json(notifications);
        } catch (error) {
            next(error);
        }
    }

    async getUnreadCount(
        req: Request,
        res: Response<NotificationUnreadCountResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const unreadCount = await notificationsService.getUnreadCount(req.session.user!);

            res.json(unreadCount);
        } catch (error) {
            next(error);
        }
    }

    async createNotification(
        req: Request,
        res: Response<NotificationResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = notificationSchema.parse(req.body);
            const notification = await notificationsService.createNotification(input);

            res.status(201).json(notification);
        } catch (error) {
            next(error);
        }
    }

    async updateNotification(
        req: Request,
        res: Response<NotificationResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = notificationIdSchema.parse(req.params);
            const input = patchNotificationSchema.parse(req.body);
            const notification = await notificationsService.updateNotification(params.id, input);

            res.json(notification);
        } catch (error) {
            next(error);
        }
    }

    async deleteNotification(
        req: Request,
        res: Response<NotificationActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = notificationIdSchema.parse(req.params);

            await notificationsService.deleteNotification(params.id);

            res.json({ message: 'Notification successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }

    async markAsRead(
        req: Request,
        res: Response<NotificationActionResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = notificationIdSchema.parse(req.params);

            await notificationsService.markAsRead(params.id, req.session.user!);

            res.json({ message: 'Notification successfully marked as read.' });
        } catch (error) {
            next(error);
        }
    }

    async markAllAsRead(
        req: Request,
        res: Response<NotificationMarkAllReadResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const result = await notificationsService.markAllAsRead(req.session.user!);

            res.json(result);
        } catch (error) {
            next(error);
        }
    }
}
