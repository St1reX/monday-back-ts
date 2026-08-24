import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../errors/errors.js';
import {
    accessLevels,
    hasRequiredAccessLevel,
    type AccessLevel,
} from '../../shared/constants/accessLevels.js';
import { allDepartments } from '../../shared/constants/departments.js';
import type { DepartmentSlug } from '../../shared/constants/departments.js';
import type { ModuleSlug } from '../../shared/constants/modules.js';
import { getApiKeyFromRequest } from '../../shared/utils/getApiKeyFromRequest.js';

type ModuleAccessRequirement = {
    module: ModuleSlug;
    level?: AccessLevel;
    department?: DepartmentSlug;
};

type DepartmentAccessRequirement = {
    department: DepartmentSlug;
    level?: AccessLevel;
};

const globalScope = 'global';

function departmentScopeKey(departmentSlug: string): string {
    return `department:${departmentSlug}`;
}

function requireAuthenticatedUser(req: Request) {
    const user = req.session.user;
    if (user) return user;

    throw new AppError(ErrorNames.UNAUTHORIZED, 401, 'Zaloguj się, aby kontynuować.');
}

export function requireDepartment(requirements: DepartmentAccessRequirement[]) {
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

export function requireModule(requirements: ModuleAccessRequirement[]) {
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

export function requireModuleOrEnvApiKey(requirements: ModuleAccessRequirement[], apiKeys: string[]) {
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

export function requireModuleAndApiKey(requirements: ModuleAccessRequirement[], apiKeys: string[]) {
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

function hasDepartmentAccess(
    user: NonNullable<Request['session']['user']>,
    requirement: DepartmentAccessRequirement,
): boolean {
    const requiredLevel = requirement.level || accessLevels.read;

    return user.access.departments.some(
        (access) =>
            (access.departmentSlug === requirement.department ||
                access.departmentSlug === allDepartments) &&
            hasRequiredAccessLevel(access.accessLevel, requiredLevel),
    );
}

function hasModuleAccess(
    user: NonNullable<Request['session']['user']>,
    requirement: ModuleAccessRequirement,
): boolean {
    const requiredLevel = requirement.level || accessLevels.read;
    const requiredDepartmentScope = requirement.department
        ? departmentScopeKey(requirement.department)
        : null;

    return user.access.modules.some((access) => {
        if (access.moduleSlug !== requirement.module) return false;
        if (!hasRequiredAccessLevel(access.accessLevel, requiredLevel)) return false;
        if (!requiredDepartmentScope) return access.scopeKey === globalScope;

        return access.scopeKey === globalScope || access.scopeKey === requiredDepartmentScope;
    });
}
