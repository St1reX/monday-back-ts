import type { UserWithAccess } from '../repository/auth.repository.js';
import type { AccessLevel } from '../../../shared/constants/accessLevels.js';
import type { AppUser, DepartmentAccess, ModuleAccess } from '../../../types/appUser.types.js';

export function toAppUser(user: UserWithAccess): AppUser {
    return {
        id: user.id,
        username: user.username,
        avatar: user.avatar,
        accessVersion: user.accessVersion,
        role: user.role
            ? { id: user.role.id, slug: user.role.slug, name: user.role.name }
            : null,
        access: {
            departments: user.departmentAccesses.map(toDepartmentAccess),
            modules: user.role?.moduleAccesses.map(toModuleAccess) ?? [],
        },
    };
}

function toDepartmentAccess(access: UserWithAccess['departmentAccesses'][number]): DepartmentAccess {
    return {
        departmentId: access.departmentId,
        departmentSlug: access.department.slug,
        departmentName: access.department.name,
    };
}

function toModuleAccess(access: NonNullable<UserWithAccess['role']>['moduleAccesses'][number]): ModuleAccess {
    return {
        moduleId: access.moduleId,
        moduleSlug: access.module.slug,
        moduleName: access.module.name,
        accessLevel: access.accessLevel as AccessLevel,
    };
}
