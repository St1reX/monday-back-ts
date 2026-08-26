import type { Prisma } from '@prisma/client';
import type {
    ScheduleDepartmentResponse,
    ScheduleEntryResponse,
} from '../types/schedule.response.types.js';

type ScheduleEntryWithDepartment = Prisma.ProductionScheduleEntryGetPayload<{
    include: { department: true };
}>;

type ScheduleDepartment = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
};

export function toScheduleDepartmentResponse(department: ScheduleDepartment): ScheduleDepartmentResponse {
    return {
        id: department.id,
        slug: department.slug,
        name: department.name,
        shortcut: department.shortcut,
    };
}

export function toScheduleEntryResponse(entry: ScheduleEntryWithDepartment): ScheduleEntryResponse {
    const workDate = entry.workDate.toISOString().slice(0, 10);
    const startHours = Math.floor(entry.sortOrder / 60);
    const startMinutes = entry.sortOrder % 60;
    const endMinutesTotal = Math.min(entry.sortOrder + 60, 1439);
    const endHours = Math.floor(endMinutesTotal / 60);
    const endMinutes = endMinutesTotal % 60;

    return {
        id: entry.id,
        departmentId: entry.departmentId,
        departmentSlug: entry.department.slug,
        departmentName: entry.department.name,
        workDate,
        machineName: entry.machineName,
        personName: entry.personName,
        timeMinutes: entry.sortOrder,
        start: `${workDate}T${String(startHours).padStart(2, '0')}:${String(startMinutes).padStart(2, '0')}:00`,
        end: `${workDate}T${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}:00`,
        createdAt: entry.createdAt.toISOString(),
        updatedAt: entry.updatedAt.toISOString(),
    };
}
