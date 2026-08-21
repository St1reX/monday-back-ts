import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { UserSettingsController } from './userSettings.controller.js';

const userSettingsRouter = Router();
const userSettingsController = new UserSettingsController();

userSettingsRouter.get('/', requireAuth, userSettingsController.getSettings);
userSettingsRouter.post('/', requireAuth, userSettingsController.saveSetting);

export default userSettingsRouter;
