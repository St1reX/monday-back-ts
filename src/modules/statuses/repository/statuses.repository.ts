import type { WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    GetStatusesQuery,
    PatchStatusColorRequest,
} from '../types/requests/statuses.request.types.js';

export class StatusesRepository {
    async findStatuses(query: GetStatusesQuery): Promise<WorkflowStatus[]> {
        return prisma.workflowStatus.findMany({
            where: {
                scope: query.scope,
                departmentId: query.departmentId,
                active: query.active,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
    }

    async findStatusById(id: number): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findUnique({
            where: { id },
        });
    }

    async updateStatusColor(id: number, data: PatchStatusColorRequest): Promise<WorkflowStatus> {
        return prisma.workflowStatus.update({
            where: { id },
            data: { color: data.color },
        });
    }
}
