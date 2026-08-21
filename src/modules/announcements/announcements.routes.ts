import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { AnnouncementsController } from './controllers/announcements.controller.js';
import { AnnouncementCommentsController } from './controllers/announcementComments.controller.js';
import { AnnouncementReactionsController } from './controllers/announcementReactions.controller.js';

const canManageAnnouncements = requireModule([
    { module: modules.announcements, level: accessLevels.manage },
]);

const announcementsRouter = Router();
const announcementsController = new AnnouncementsController();
const announcementCommentsController = new AnnouncementCommentsController();
const announcementReactionsController = new AnnouncementReactionsController();

announcementsRouter.get('/', requireAuth, announcementsController.getAnnouncements);
announcementsRouter.get('/targets', requireAuth, canManageAnnouncements, announcementsController.getTargets);
announcementsRouter.get('/unread-count', requireAuth, announcementsController.getUnreadCount);
announcementsRouter.get('/unread', requireAuth, announcementsController.getUnreadAnnouncements);
announcementsRouter.post('/', requireAuth, canManageAnnouncements, announcementsController.createAnnouncement);
announcementsRouter.post('/read-all', requireAuth, announcementsController.markAllAsRead);
announcementsRouter.put('/:id', requireAuth, canManageAnnouncements, announcementsController.updateAnnouncement);
announcementsRouter.delete('/:id', requireAuth, canManageAnnouncements, announcementsController.deleteAnnouncement);
announcementsRouter.get('/:id/stats', requireAuth, canManageAnnouncements, announcementsController.getAnnouncementStats);
announcementsRouter.post('/:id/read', requireAuth, announcementsController.markAsRead);
announcementsRouter.post('/:id/comments', requireAuth, announcementCommentsController.addComment);
announcementsRouter.post('/:id/reactions', requireAuth, announcementReactionsController.toggleReaction);

export default announcementsRouter;
