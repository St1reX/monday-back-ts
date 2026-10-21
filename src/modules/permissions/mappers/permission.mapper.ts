import type {
    PermissionRoleWithAccess,
    PermissionUserWithAccess,
} from '../repository/permissions.repository.js';
import type {
    PermissionRoleResponse,
    PermissionUserResponse,
} from '../types/responses/permissions.response.types.js';

export function toPermissionRoleResponse(
    role: PermissionRoleWithAccess,
): PermissionRoleResponse {
    return {
        id: role.id,
        slug: role.slug,
        name: role.name,
        description: role.description,
        moduleAccesses: role.moduleAccesses.map((access) => ({
            id: access.moduleId,
            name: access.module.name,
            accessLevel: access.accessLevel,
        })),
        createdAt: role.createdAt.toISOString(),
        updatedAt: role.updatedAt.toISOString(),
    };
}

export function toPermissionUserResponse(
    user: PermissionUserWithAccess,
): PermissionUserResponse {
    return {
        id: user.id,
        username: user.username,
        avatar: user.avatar,
        createdAt: user.createdAt.toISOString(),
        role: user.role,
        departmentAccesses: user.departmentAccesses.map((access) => ({
            id: access.departmentId,
            name: access.department.name,
        })),
    };
}
