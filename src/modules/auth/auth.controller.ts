import type { NextFunction, Request, Response } from 'express';
import { sessionCookieName } from '../../config/session.js';
import { destroySession, saveSession } from '../../shared/utils/http/session.js';
import { authCredentialsSchema, changePasswordSchema, authUserIdParamsSchema } from './schemas/auth.schema.js';
import { AuthService } from './auth.service.js';
import type { AuthSuccessResponse, AuthUserResponse } from './types/auth.types.js';
import type { OnlineUserResponse } from './types/auth.response.types.js';
import type { AppUser } from '../../types/appUser.types.js';

const authService = new AuthService();

export class AuthController {
    async getUser(req: Request, res: Response<AppUser>, next: NextFunction): Promise<void> {
        try {
            const { id } = authUserIdParamsSchema.parse(req.params);
            const user = await authService.getUser(id);
            res.setHeader('Cache-Control', 'no-store');
            res.json(user);
        } catch (error) {
            next(error);
        }
    }

    async logoutUser(req: Request, res: Response<AuthSuccessResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = authUserIdParamsSchema.parse(req.params);
            const actorId = req.session.user!.id;
            await authService.logoutUser(id, actorId);

            if (id === actorId) {
                await destroySession(req);
                res.clearCookie(sessionCookieName);
            }

            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }

    async getOnlineUsers(_req: Request, res: Response<OnlineUserResponse[]>, next: NextFunction): Promise<void> {
        try {
            const users = await authService.getOnlineUsers();
            res.setHeader('Cache-Control', 'no-store');
            res.json(users);
        } catch (error) {
            next(error);
        }
    }

    async logoutAll(req: Request, res: Response<AuthSuccessResponse>, next: NextFunction): Promise<void> {
        try {
            await authService.logoutAll(req.session.user!.id);
            await destroySession(req);

            res.clearCookie(sessionCookieName);
            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }

    async register(req: Request, res: Response<AuthUserResponse>, next: NextFunction): Promise<void> {
        try {
            const input = authCredentialsSchema.parse(req.body);
            const user = await authService.register(input);

            req.session.user = user;
            await saveSession(req);

            res.status(201).json({ user });
        } catch (error) {
            next(error);
        }
    }

    async login(req: Request, res: Response<AuthUserResponse>, next: NextFunction): Promise<void> {
        try {
            const input = authCredentialsSchema.parse(req.body);
            const user = await authService.login(input);

            req.session.user = user;
            await saveSession(req);

            res.json({ user });
        } catch (error) {
            next(error);
        }
    }

    async logout(req: Request, res: Response<AuthSuccessResponse>, next: NextFunction): Promise<void> {
        try {
            await destroySession(req);

            res.clearCookie(sessionCookieName);
            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }

    async me(req: Request, res: Response<AuthUserResponse | { user: null }>, next: NextFunction): Promise<void> {
        try {
            const sessionUser = req.session.user!;
            const user = await authService.getCurrentUser(sessionUser.id, sessionUser.accessVersion);
            req.session.user = user;
            await saveSession(req);

            res.json({ user });
        } catch (error) {
            next(error);
        }
    }

    async changePassword(req: Request, res: Response<AuthSuccessResponse>, next: NextFunction): Promise<void> {
        try {
            const input = changePasswordSchema.parse(req.body);

            await authService.changePassword(req.session.user!.id, input);

            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }
}
