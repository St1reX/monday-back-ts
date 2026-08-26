import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../errors/errors.js';
import type { AccessLevel } from '../../shared/constants/accessLevels.js';
import type { DepartmentSlug } from '../../shared/constants/departments.js';
import type { ModuleSlug } from '../../shared/constants/modules.js';
import {
    hasDepartmentAccess,
    hasModuleAccess,
} from '../../shared/access/access.service.js';
import { getApiKeyFromRequest } from '../../shared/utils/getApiKeyFromRequest.js';

type MiddlewareModuleAccessRequirement = {
    module: ModuleSlug;
    level?: AccessLevel;
    department?: DepartmentSlug;
};

type MiddlewareDepartmentAccessRequirement = {
    department: DepartmentSlug;
    level?: AccessLevel;
};

function requireAuthenticatedUser(req: Request) {
    const user = req.session.user;
    if (user) return user;

    throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Zaloguj się, aby kontynuować.');
}

export function requireDepartment(requirements: MiddlewareDepartmentAccessRequirement[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = requireAuthenticatedUser(req);
            const hasAccess = requirements.some((requirement) =>
                hasDepartmentAccess(user, requirement),
            );

            if (!hasAccess) {
                throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego działu.');
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}

export function requireModule(requirements: MiddlewareModuleAccessRequirement[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = requireAuthenticatedUser(req);
            const hasAccess = requirements.some((requirement) =>
                hasModuleAccess(user, requirement),
            );

            if (!hasAccess) {
                throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego modułu.');
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}

export function requireModuleOrEnvApiKey(requirements: MiddlewareModuleAccessRequirement[], apiKeys: string[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = req.session.user;
            if (user && requirements.some((requirement) => hasModuleAccess(user, requirement))) {
                next();
                return;
            }

            const apiKey = getApiKeyFromRequest(req);
            if (apiKey && apiKeys.includes(apiKey)) {
                next();
                return;
            }

            if (!user) {
                throw new AppError(
                    ErrorNames.UNAUTHORIZED,
                    401,
                    'Zaloguj się albo podaj prawidłowy klucz API.',
                );
            }

            throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego modułu.');
        } catch (error) {
            next(error);
        }
    };
}

export function requireModuleAndApiKey(requirements: MiddlewareModuleAccessRequirement[], apiKeys: string[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = requireAuthenticatedUser(req);
            const hasAccess = requirements.some((requirement) =>
                hasModuleAccess(user, requirement),
            );

            if (!hasAccess) {
                throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego modułu.');
            }

            const apiKey = getApiKeyFromRequest(req);
            if (!apiKey || !apiKeys.includes(apiKey)) {
                throw new AppError(
                    ErrorNames.UNAUTHORIZED,
                    401,
                    'Nieprawidłowy klucz API.',
                );
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}
