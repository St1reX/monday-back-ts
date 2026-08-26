import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { UserSettingsController } from './userSettings.controller.js';
import { userAvatarUpload } from './uploads/userSettings.upload.js';

const userSettingsRouter = Router();
const userSettingsController = new UserSettingsController();

userSettingsRouter.get('/', requireAuth, userSettingsController.getSettings);
userSettingsRouter.post('/', requireAuth, userSettingsController.saveSetting);
userSettingsRouter.post('/avatar', requireAuth, userAvatarUpload.single('avatar'), userSettingsController.uploadAvatar);

export default userSettingsRouter;
