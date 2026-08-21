import type { WorkflowStatus } from '@prisma/client';
import type { StatusResponse } from '../types/statuses.response.types.js';

export function toStatusResponse(status: WorkflowStatus): StatusResponse {
    return {
        id: status.id,
        scope: status.scope,
        code: status.code,
        label: status.label,
        color: status.color,
        icon: status.icon,
        sortOrder: status.sortOrder,
        isDefault: status.isDefault,
        isTerminal: status.isTerminal,
        active: status.active,
        departmentId: status.departmentId,
        createdAt: status.createdAt.toISOString(),
        updatedAt: status.updatedAt.toISOString(),
    };
}
