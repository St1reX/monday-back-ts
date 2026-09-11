import { AppError, ErrorNames } from '../../errors/errors.js';
import type { AppUser } from '../../types/appUser.types.js';
import {
    accessLevels,
    hasRequiredAccessLevel,
    type AccessLevel,
} from '../constants/accessLevels.js';

export type ModuleAccessRequirement = {
    module: string;
    level?: AccessLevel;
    department?: string;
};

export type DepartmentAccessRequirement = {
    department: string;
    level?: AccessLevel;
};

export function getAccessibleDepartmentSlugs(user: AppUser): string[] {
    return user.access.departments.map((department) => department.departmentSlug);
}

export function hasDepartmentAccess(
    user: AppUser,
    requirement: DepartmentAccessRequirement,
): boolean {
    const requiredLevel = requirement.level || accessLevels.read;

    return user.access.departments.some(
        (access) =>
            access.departmentSlug === requirement.department &&
            hasRequiredAccessLevel(access.accessLevel, requiredLevel),
    );
}

export function assertDepartmentAccess(
    user: AppUser,
    requirement: DepartmentAccessRequirement,
): void {
    if (hasDepartmentAccess(user, requirement)) {
        return;
    }

    throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego działu.');
}

export function hasModuleAccess(
    user: AppUser,
    requirement: ModuleAccessRequirement,
): boolean {
    const requiredLevel = requirement.level || accessLevels.read;

    return user.access.modules.some((access) => {
        if (access.moduleSlug !== requirement.module) return false;
        if (!hasRequiredAccessLevel(access.accessLevel, requiredLevel)) return false;
        return true;
    });
}

export function assertModuleAccess(
    user: AppUser,
    requirement: ModuleAccessRequirement,
): void {
    if (hasModuleAccess(user, requirement)) {
        return;
    }

    throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego modułu.');
}
