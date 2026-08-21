import type { UserWithAccess } from '../repository/auth.repository.js';
import type { AccessLevel } from '../../../shared/constants/accessLevels.js';
import type { AppUser, DepartmentAccess, ModuleAccess } from '../../../types/appUser.types.js';

const defaultScopeKey = 'global';

export function toAppUser(user: UserWithAccess): AppUser {
    return {
        id: user.id,
        username: user.username,
        department: user.department,
        avatar: user.avatar,
        access: {
            departments: user.departmentAccesses.map(toDepartmentAccess),
            modules: user.moduleAccesses.map(toModuleAccess),
        },
    };
}

function toDepartmentAccess(access: UserWithAccess['departmentAccesses'][number]): DepartmentAccess {
    return {
        departmentId: access.departmentId,
        departmentSlug: access.department.slug,
        departmentName: access.department.name,
        accessLevel: access.accessLevel as AccessLevel,
    };
}

function toModuleAccess(access: UserWithAccess['moduleAccesses'][number]): ModuleAccess {
    return {
        moduleId: access.moduleId,
        moduleSlug: access.module.slug,
        moduleName: access.module.name,
        departmentId: access.departmentId,
        departmentSlug: access.department?.slug || null,
        departmentName: access.department?.name || null,
        scopeKey: access.scopeKey || defaultScopeKey,
        accessLevel: access.accessLevel as AccessLevel,
    };
}
