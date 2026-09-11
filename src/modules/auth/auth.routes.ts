import { Router } from 'express';
import { requireAuth, requireGuest } from '../../middleware/auth/auth.middleware.js';
import { AuthController } from './auth.controller.js';

const authRouter = Router();
const authController = new AuthController();

authRouter.post('/register', requireGuest, authController.register);
authRouter.post('/login', requireGuest, authController.login);
authRouter.post('/logout', requireAuth, authController.logout);
authRouter.post('/change-password', requireAuth, authController.changePassword);
authRouter.get('/me', requireAuth, authController.me);

export default authRouter;
