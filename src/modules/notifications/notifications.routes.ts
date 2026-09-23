import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { NotificationsController } from './controllers/notifications.controller.js';

const notificationsRouter = Router();
const notificationsController = new NotificationsController();
notificationsRouter.get('/', requireAuth, notificationsController.getUnreadNotifications);
notificationsRouter.post('/read-all', requireAuth, notificationsController.markAllAsRead);
notificationsRouter.post('/:id/read', requireAuth, notificationsController.markAsRead);
export default notificationsRouter;
