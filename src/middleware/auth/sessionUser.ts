import type { Request } from 'express';
import { prisma } from '../../config/prisma.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import type { AppUser } from '../../types/appUser.types.js';

export async function getCurrentSessionUser(req: Request): Promise<AppUser> {
    const sessionUser = req.session.user;
    if (!sessionUser) {
        throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Zaloguj się, aby kontynuować.');
    }

    const user = await prisma.appUser.findUnique({
        where: { id: sessionUser.id },
        select: { accessVersion: true },
    });

    if (!user || user.accessVersion !== sessionUser.accessVersion) {
        await destroySession(req);
        throw new AppError(
            ErrorNames.UNAUTHORIZED,
            401,
            'Twoje uprawnienia zostały zmienione. Zaloguj się ponownie.',
        );
    }

    return sessionUser;
}

export async function hasCurrentSessionUser(req: Request): Promise<boolean> {
    try {
        await getCurrentSessionUser(req);
        return true;
    } catch (error) {
        if (error instanceof AppError && error.name === ErrorNames.UNAUTHORIZED) {
            return false;
        }

        throw error;
    }
}

function destroySession(req: Request): Promise<void> {
    return new Promise((resolve, reject) => {
        req.session.destroy((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
}
