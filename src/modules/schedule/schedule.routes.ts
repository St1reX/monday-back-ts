import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { ScheduleController } from './schedule.controller.js';

const scheduleRouter = Router();
const scheduleController = new ScheduleController();

scheduleRouter.get('/departments', requireAuth, scheduleController.getDepartments);
scheduleRouter.get('/entries', requireAuth, scheduleController.getEntries);
scheduleRouter.post('/entries', requireAuth, scheduleController.addEntry);
scheduleRouter.patch('/entries/:id', requireAuth, scheduleController.patchEntry);
scheduleRouter.delete('/entries/:id', requireAuth, scheduleController.deleteEntry);

export default scheduleRouter;
