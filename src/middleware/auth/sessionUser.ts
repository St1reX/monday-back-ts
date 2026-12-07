import type { Request } from 'express';
import { prisma } from '../../config/prisma.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import type { AppUser } from '../../types/appUser.types.js';
import { destroySession } from '../../shared/utils/http/session.js';

export async function getCurrentSessionUser(req: Pick<Request, 'session'>): Promise<AppUser> {
    const sessionUser = req.session.user;
    if (!sessionUser) {
        throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Zaloguj się, aby kontynuować.');
    }

    // Dane i uprawnienia użytkownika są zapisane w sesji. Zmiana uprawnień lub hasła
    // zwiększa accessVersion w bazie, co unieważnia sesje ze starszą wersją danych.
    const user = await prisma.appUser.findUnique({
        where: { id: sessionUser.id },
        select: { accessVersion: true },
    });

    if (!user || user.accessVersion !== sessionUser.accessVersion) {
        await destroySession(req);
        throw new AppError(
            ErrorNames.UNAUTHORIZED,
            401,
            'Sesja jest nieaktualna. Zaloguj się ponownie.',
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
