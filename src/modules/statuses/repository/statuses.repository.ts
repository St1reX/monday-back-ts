import type { WorkflowStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddStatusRequest,
    GetStatusesQuery,
    PatchStatusRequest,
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

    async findStatusByScopeCode(input: {
        scope: string;
        code: string;
        departmentId?: number | null;
    }): Promise<WorkflowStatus | null> {
        return prisma.workflowStatus.findFirst({
            where: {
                scope: input.scope,
                code: input.code,
                departmentId: input.departmentId ?? null,
            },
        });
    }

    async departmentExists(departmentId: number): Promise<boolean> {
        const department = await prisma.department.findUnique({
            where: { id: departmentId },
            select: { id: true },
        });

        return Boolean(department);
    }

    async createStatus(data: AddStatusRequest): Promise<WorkflowStatus> {
        return prisma.workflowStatus.create({
            data: {
                scope: data.scope,
                code: data.code,
                label: data.label,
                color: data.color || null,
                icon: data.icon || null,
                sortOrder: data.sortOrder ?? 0,
                isDefault: data.isDefault ?? false,
                isTerminal: data.isTerminal ?? false,
                active: data.active ?? true,
                departmentId: data.departmentId ?? null,
            },
        });
    }

    async updateStatus(id: number, data: PatchStatusRequest): Promise<WorkflowStatus> {
        return prisma.workflowStatus.update({
            where: { id },
            data,
        });
    }

    async deactivateStatus(id: number): Promise<void> {
        await prisma.workflowStatus.update({
            where: { id },
            data: { active: false },
        });
    }
}
