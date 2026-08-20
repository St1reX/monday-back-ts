import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../errors/errors.js';
import type { AccessLevel } from '../../modules/auth/types/appUser.types.js';
import { hasRequiredAccessLevel } from './accessLevels.js';

type RequestValueResolver = string | ((req: Request) => string | null | undefined);

type DepartmentGuardOptions = {
    department: RequestValueResolver;
    level?: AccessLevel;
};

type ModuleGuardOptions = {
    module: RequestValueResolver;
    level?: AccessLevel;
    department?: RequestValueResolver;
};

const globalScope = 'global';

function resolveRequestValue(req: Request, value: RequestValueResolver): string | null {
    const resolved = typeof value === 'function' ? value(req) : value;
    const normalized = String(resolved || '').trim().toLowerCase();

    return normalized || null;
}

function departmentScopeKey(departmentSlug: string): string {
    return `department:${departmentSlug}`;
}

function requireAuthenticatedUser(req: Request) {
    const user = req.session.user;
    if (user) return user;

    throw new AppError(
        ErrorNames.UNAUTHORIZED,
        401,
        'Zaloguj się, aby kontynuować.',
    );
}

export function requireDepartment(options: DepartmentGuardOptions) {
    return (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = requireAuthenticatedUser(req);
            const departmentSlug = resolveRequestValue(req, options.department);
            const requiredLevel = options.level || 'read';

            const hasAccess = user.access.departments.some((access) =>
                access.departmentSlug === departmentSlug &&
                hasRequiredAccessLevel(access.accessLevel, requiredLevel),
            );

            if (!departmentSlug || !hasAccess) {
                throw new AppError(
                    ErrorNames.FORBIDDEN,
                    403,
                    'Brak uprawnień do tego działu.',
                );
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}

export function requireModule(options: ModuleGuardOptions) {
    return (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = requireAuthenticatedUser(req);
            const moduleSlug = resolveRequestValue(req, options.module);
            const departmentSlug = options.department
                ? resolveRequestValue(req, options.department)
                : null;
            const requiredLevel = options.level || 'read';
            const requiredDepartmentScope = departmentSlug ? departmentScopeKey(departmentSlug) : null;

            const hasAccess = user.access.modules.some((access) => {
                if (access.moduleSlug !== moduleSlug) return false;
                if (!hasRequiredAccessLevel(access.accessLevel, requiredLevel)) return false;
                if (!requiredDepartmentScope) return access.scopeKey === globalScope;

                return access.scopeKey === globalScope || access.scopeKey === requiredDepartmentScope;
            });

            if (!moduleSlug || !hasAccess) {
                throw new AppError(
                    ErrorNames.FORBIDDEN,
                    403,
                    'Brak uprawnień do tego modułu.',
                );
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}
