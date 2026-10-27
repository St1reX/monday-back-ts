import type { Prisma } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import type {
    ScheduleDepartmentResponse,
    ScheduleEntryResponse,
} from '../types/responses/schedule.response.types.js';

type ScheduleEntryWithDepartment = Prisma.ProductionScheduleEntryGetPayload<{
    include: { department: true };
}>;

type ScheduleDepartment = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
};

export function toScheduleDepartmentResponse(
    department: ScheduleDepartment,
): ScheduleDepartmentResponse {
    return {
        id: department.id,
        slug: department.slug,
        name: department.name,
        shortcut: department.shortcut,
    };
}

export function toScheduleEntryResponse(
    entry: ScheduleEntryWithDepartment,
): ScheduleEntryResponse {
    const workDate = moment.utc(entry.workDate).format('YYYY-MM-DD');
    const endMinutesTotal = Math.min(entry.sortOrder + 60, 1439);

    return {
        id: entry.id,
        departmentId: entry.departmentId,
        departmentSlug: entry.department.slug,
        departmentName: entry.department.name,
        workDate,
        machineName: entry.machineName,
        personName: entry.personName,
        timeMinutes: entry.sortOrder,
        start: moment
            .utc(entry.workDate)
            .startOf('day')
            .add(entry.sortOrder, 'minutes')
            .format('YYYY-MM-DDTHH:mm:ss'),
        end: moment
            .utc(entry.workDate)
            .startOf('day')
            .add(endMinutesTotal, 'minutes')
            .format('YYYY-MM-DDTHH:mm:ss'),
        createdAt: moment(entry.createdAt).toISOString(),
        updatedAt: moment(entry.updatedAt).toISOString(),
    };
}
