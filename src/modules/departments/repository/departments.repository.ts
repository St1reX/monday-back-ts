import type { Department, Prisma } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type {
    AddDepartmentRequest,
    GetDepartmentsQuery,
    PatchDepartmentRequest,
} from '../types/requests/departments.request.types.js';

const departmentSettingsInclude = {
    notificationRecipient: { select: { id: true, username: true } },
    defaultPrintClient: { select: { id: true, name: true } },
    cuttingPalletStatus: { select: { id: true, code: true, label: true } },
} satisfies Prisma.DepartmentInclude;

export type DepartmentWithSettings = Prisma.DepartmentGetPayload<{
    include: typeof departmentSettingsInclude;
}>;

export class DepartmentsRepository {
    async findDepartments(query: GetDepartmentsQuery): Promise<Department[]> {
        return prisma.department.findMany({
            where: {
                active: query.active ? 1 : 0,
            },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });
    }

    async findDepartmentById(id: number): Promise<Department | null> {
        return prisma.department.findUnique({
            where: { id },
        });
    }

    async findDepartmentBySlug(slug: string): Promise<Department | null> {
        return prisma.department.findUnique({
            where: { slug },
        });
    }

    async findDepartmentSettings(): Promise<DepartmentWithSettings[]> {
        return prisma.department.findMany({
            include: departmentSettingsInclude,
            orderBy: [{ active: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        });
    }

    async findDepartmentSettingsById(id: number): Promise<DepartmentWithSettings | null> {
        return prisma.department.findUnique({
            where: { id },
            include: departmentSettingsInclude,
        });
    }

    async findNotificationRecipientById(id: number): Promise<{ id: number; username: string } | null> {
        return prisma.appUser.findUnique({
            where: { id },
            select: { id: true, username: true },
        });
    }

    async findActivePrintClientById(id: number): Promise<{ id: number; name: string } | null> {
        return prisma.printClient.findFirst({
            where: { id, active: 1 },
            select: { id: true, name: true },
        });
    }

    async findActiveDepartmentItemStatus(id: number, departmentId: number) {
        return prisma.workflowStatus.findFirst({
            where: {
                id,
                departmentId,
                scope: 'department_item',
                active: true,
            },
            select: { id: true },
        });
    }

    async findDepartmentSettingsOptions(): Promise<{
        notificationRecipients: Array<{ id: number; username: string }>;
        printClients: Array<{ id: number; name: string }>;
        cuttingPalletStatuses: Array<{ id: number; departmentId: number; code: string; label: string }>;
    }> {
        const [notificationRecipients, printClients, workflowStatuses] = await Promise.all([
            prisma.appUser.findMany({
                select: { id: true, username: true },
                orderBy: { username: 'asc' },
            }),
            prisma.printClient.findMany({
                where: { active: 1 },
                select: { id: true, name: true },
                orderBy: { name: 'asc' },
            }),
            prisma.workflowStatus.findMany({
                where: { scope: 'department_item', active: true, departmentId: { not: null } },
                select: { id: true, departmentId: true, code: true, label: true },
                orderBy: [{ departmentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
            }),
        ]);

        const cuttingPalletStatuses = workflowStatuses
            .filter((status): status is typeof status & { departmentId: number } => status.departmentId !== null)
            .map((status) => ({
                id: status.id,
                departmentId: status.departmentId,
                code: status.code,
                label: status.label,
            }));

        return {
            notificationRecipients,
            printClients,
            cuttingPalletStatuses,
        };
    }

    async createDepartment(data: AddDepartmentRequest): Promise<Department> {
        return prisma.department.create({
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut || null,
                color: data.color || null,
                active: data.active === false ? 0 : 1,
            },
        });
    }

    async updateDepartment(id: number, data: PatchDepartmentRequest): Promise<DepartmentWithSettings> {
        return prisma.department.update({
            where: { id },
            data: {
                slug: data.slug,
                name: data.name,
                shortcut: data.shortcut,
                color: data.color,
                active: data.active === undefined ? undefined : data.active ? 1 : 0,
                notificationRecipientUserId: data.notificationRecipientUserId,
                defaultPrintClientId: data.defaultPrintClientId,
                overrideShortageQuantityWithMoq: data.overrideShortageQuantityWithMoq,
                autoCreatePrintJobForShortage: data.autoCreatePrintJobForShortage,
                cuttingPalletStatusId: data.cuttingPalletStatusId,
            },
            include: departmentSettingsInclude,
        });
    }

    async deactivateDepartment(id: number): Promise<void> {
        await prisma.department.update({
            where: { id },
            data: { active: 0 },
        });
    }

}
