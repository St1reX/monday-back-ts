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
};

export type DepartmentAccessRequirement = {
    department: string;
    level?: AccessLevel;
};

/** Zwraca slugi działów przypisanych użytkownikowi w przekazanych danych dostępu. */
export function getAccessibleDepartmentSlugs(user: AppUser): string[] {
    return user.access.departments.map((department) => department.departmentSlug);
}

/** Sprawdza samo przypisanie do działu; pole level nie wpływa na wynik, poziomy dostępu dotyczą modułów. */
export function hasDepartmentAccess(
    user: AppUser,
    requirement: DepartmentAccessRequirement,
): boolean {
    return user.access.departments.some(
        (access) => access.departmentSlug === requirement.department,
    );
}

/** Zgłasza błąd 403 przy braku przypisania do działu; przekazane level nie jest sprawdzane. */
export function assertDepartmentAccess(
    user: AppUser,
    requirement: DepartmentAccessRequirement,
): void {
    if (hasDepartmentAccess(user, requirement)) {
        return;
    }

    throw new AppError(ErrorNames.FORBIDDEN, 403, 'Brak uprawnień do tego działu.');
}

/** Sprawdza dostęp do modułu na wymaganym lub wyższym poziomie; domyślnie wymaga poziomu read. */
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

