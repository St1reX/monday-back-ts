import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../errors/errors.js';
import type { AccessLevel } from '../../shared/constants/accessLevels.js';
import type { DepartmentSlug } from '../../shared/constants/departments.js';
import type { ModuleSlug } from '../../shared/constants/modules.js';
import {
    hasDepartmentAccess,
    hasModuleAccess,
} from '../../shared/access/access.service.js';
import { getCurrentSessionUser } from './sessionUser.js';

type MiddlewareModuleAccessRequirement = {
    module: ModuleSlug;
    level?: AccessLevel;
};

type MiddlewareDepartmentAccessRequirement = {
    department: DepartmentSlug;
    level?: AccessLevel;
};

export function requireDepartment(requirements: MiddlewareDepartmentAccessRequirement[]) {
    return async (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = await getCurrentSessionUser(req);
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
    return async (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = await getCurrentSessionUser(req);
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
