import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { NotificationsController } from './controllers/notifications.controller.js';

const canManageNotifications = requireModule([
    { module: modules.notifications, level: accessLevels.manage },
]);

const notificationsRouter = Router();
const notificationsController = new NotificationsController();

notificationsRouter.get('/', requireAuth, notificationsController.getNotifications);
notificationsRouter.get('/unread-count', requireAuth, notificationsController.getUnreadCount);
notificationsRouter.post('/', requireAuth, canManageNotifications, notificationsController.createNotification);
notificationsRouter.post('/read-all', requireAuth, notificationsController.markAllAsRead);
notificationsRouter.patch('/:id', requireAuth, canManageNotifications, notificationsController.updateNotification);
notificationsRouter.delete('/:id', requireAuth, canManageNotifications, notificationsController.deleteNotification);
notificationsRouter.post('/:id/read', requireAuth, notificationsController.markAsRead);

export default notificationsRouter;
