import type { WorkflowStatus } from '@prisma/client';

import { statusScopes } from '../constants/statuses.const.js';
import { prisma } from '../../../config/prisma.js';
import type {
    CreateEditableStatusRequest,
    GetStatusesQuery,
    PatchEditableStatusRequest,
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

    async createStatus(data: CreateEditableStatusRequest & { code: string }): Promise<WorkflowStatus> {
        return prisma.workflowStatus.create({
            data,
        });
    }

    async updateStatus(id: number, data: PatchEditableStatusRequest): Promise<WorkflowStatus> {
        return prisma.workflowStatus.update({
            where: { id },
            data,
        });
    }

    async deleteStatus(id: number): Promise<void> {
        await prisma.workflowStatus.delete({ where: { id } });
    }

    async departmentExists(id: number): Promise<boolean> {
        const department = await prisma.department.findUnique({
            where: { id },
            select: { id: true },
        });

        return Boolean(department);
    }

    async countStatusUsage(status: WorkflowStatus, activeOnly: boolean): Promise<number> {
        if (status.scope === statusScopes.shortage) {
            return prisma.brakiShortage.count({
                where: {
                    statusId: status.id,
                    ...(activeOnly ? { isArchived: false } : {}),
                },
            });
        }

        return prisma.orderItem.count({
            where: {
                statusId: status.id,
                ...(activeOnly ? { order: { isArchived: false } } : {}),
            },
        });
    }

    async findActiveRoleConflict(
        status: Pick<WorkflowStatus, 'scope' | 'departmentId'> & { id?: number },
        role: 'isCutStatus' | 'isTerminal' | 'isArchiveStatus',
    ): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                ...(status.id ? { id: { not: status.id } } : {}),
                scope: status.scope,
                departmentId: status.departmentId,
                active: true,
                [role]: true,
                ...(status.scope === statusScopes.shortage && role === 'isTerminal'
                    ? { isArchiveStatus: false }
                    : {}),
            },
            orderBy: { id: 'asc' },
        });
    }
}
