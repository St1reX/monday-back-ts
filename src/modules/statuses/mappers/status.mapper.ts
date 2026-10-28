import type { WorkflowStatus } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import type { StatusResponse } from '../types/responses/statuses.response.types.js';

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
        isCutStatus: status.isCutStatus,
        isTerminal: status.isTerminal,
        isArchiveStatus: status.isArchiveStatus,
        active: status.active,
        departmentId: status.departmentId,
        createdAt: moment(status.createdAt).toISOString(),
        updatedAt: moment(status.updatedAt).toISOString(),
    };
}
