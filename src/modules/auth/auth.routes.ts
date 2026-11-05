import { Router } from 'express';
import { requireAuth, requireGuest } from '../../middleware/auth/auth.middleware.js';
import { AuthController } from './auth.controller.js';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';

const isAdmin = requireModule([
    { module: modules.administration, level: accessLevels.manage },
]);

const authRouter = Router();
const authController = new AuthController();

authRouter.post('/register', requireGuest, authController.register);
authRouter.post('/login', requireGuest, authController.login);
authRouter.post('/logout', requireAuth, authController.logout);
authRouter.post('/logout-all', isAdmin, authController.logoutAll);
authRouter.post('/logout-user/:id', isAdmin, authController.logoutUser);
authRouter.post('/change-password', requireAuth, authController.changePassword);
authRouter.get('/me', requireAuth, authController.me);
authRouter.get('/users-online', isAdmin, authController.getOnlineUsers);
authRouter.get('/users/:id', isAdmin, authController.getUser);

export default authRouter;
