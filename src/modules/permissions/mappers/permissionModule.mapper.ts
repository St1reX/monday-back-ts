import type { AppModule } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import type { PermissionModuleResponse } from '../types/responses/permissions.response.types.js';

export function toPermissionModuleResponse(
    module: AppModule,
): PermissionModuleResponse {
    return {
        id: module.id,
        slug: module.slug,
        name: module.name,
        description: module.description,
        sortOrder: module.sortOrder,
        active: module.active,
        createdAt: moment(module.createdAt).toISOString(),
        updatedAt: moment(module.updatedAt).toISOString(),
    };
}
