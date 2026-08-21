import type { AppModule } from '@prisma/client';
import type { PermissionModuleResponse } from '../types/permissions.response.types.js';

export function toPermissionModuleResponse(module: AppModule): PermissionModuleResponse {
    return {
        id: module.id,
        slug: module.slug,
        name: module.name,
        description: module.description,
        sortOrder: module.sortOrder,
        active: module.active,
        createdAt: module.createdAt.toISOString(),
        updatedAt: module.updatedAt.toISOString(),
    };
}
