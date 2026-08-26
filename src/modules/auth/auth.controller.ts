import type { NextFunction, Request, Response } from 'express';
import { sessionCookieName } from '../../config/session.js';
import { authCredentialsSchema, changePasswordSchema } from './schemas/auth.schema.js';
import { AuthService } from './auth.service.js';
import type { AuthSuccessResponse, AuthUserResponse } from './types/auth.types.js';

const authService = new AuthService();

export class AuthController {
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
            const sessionUser = req.session.user;
            if (!sessionUser) {
                res.status(401).json({ user: null });
                return;
            }

            const user = await authService.getCurrentUser(sessionUser.id);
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

function saveSession(req: Request): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        req.session.save((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
}

function destroySession(req: Request): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        req.session.destroy((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
}
