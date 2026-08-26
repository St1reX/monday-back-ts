import type { AppUser } from '../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { allDepartments } from '../../shared/constants/departments.js';
import { toScheduleDepartmentResponse, toScheduleEntryResponse } from './mappers/schedule.mapper.js';
import { ScheduleRepository } from './repository/schedule.repository.js';
import type {
    AddScheduleEntryRequest,
    GetScheduleEntriesQuery,
    PatchScheduleEntryRequest,
} from './types/schedule.request.types.js';
import type {
    ScheduleDepartmentResponse,
    ScheduleEntryResponse,
} from './types/schedule.response.types.js';

const scheduleRepository = new ScheduleRepository();

export class ScheduleService {
    async getDepartments(user: AppUser): Promise<ScheduleDepartmentResponse[]> {
        const departmentSlugs = user.department === allDepartments
            ? undefined
            : user.access.departments.map((department) => department.departmentSlug);
        const departments = await scheduleRepository.findAccessibleDepartments(departmentSlugs);

        return departments.map(toScheduleDepartmentResponse);
    }

    async getEntries(query: GetScheduleEntriesQuery, user: AppUser): Promise<ScheduleEntryResponse[]> {
        if (query.departmentSlug) {
            this.ensureUserCanAccessDepartment(user, query.departmentSlug);
        }

        const entries = await scheduleRepository.findEntries({
            departmentSlug: query.departmentSlug,
            from: query.from ? new Date(`${query.from}T00:00:00.000Z`) : undefined,
            to: query.to ? new Date(`${query.to}T00:00:00.000Z`) : undefined,
        });
        const allowedSlugs = user.department === allDepartments
            ? undefined
            : user.access.departments.map((department) => department.departmentSlug);

        return entries
            .filter((entry) => !allowedSlugs || allowedSlugs.includes(entry.department.slug))
            .map(toScheduleEntryResponse);
    }

    async addEntry(input: AddScheduleEntryRequest, user: AppUser): Promise<ScheduleEntryResponse> {
        this.ensureUserCanAccessDepartment(user, input.departmentSlug);
        const department = await this.ensureDepartmentExists(input.departmentSlug);

        const entry = await scheduleRepository.createEntry({
            departmentId: department.id,
            workDate: new Date(`${input.workDate}T00:00:00.000Z`),
            machineName: input.machineName,
            personName: input.personName,
            sortOrder: input.timeMinutes,
        });

        return toScheduleEntryResponse(entry);
    }

    async patchEntry(id: number, input: PatchScheduleEntryRequest, user: AppUser): Promise<ScheduleEntryResponse> {
        const currentEntry = await this.ensureEntryExists(id);
        this.ensureUserCanAccessDepartment(user, currentEntry.department.slug);

        let departmentId: number | undefined;
        if (input.departmentSlug && input.departmentSlug !== currentEntry.department.slug) {
            this.ensureUserCanAccessDepartment(user, input.departmentSlug);
            const department = await this.ensureDepartmentExists(input.departmentSlug);
            departmentId = department.id;
        }

        const entry = await scheduleRepository.updateEntry(
            id,
            {
                departmentId,
                workDate: input.workDate ? new Date(`${input.workDate}T00:00:00.000Z`) : undefined,
                machineName: input.machineName,
                personName: input.personName,
                sortOrder: input.timeMinutes,
            },
        );

        return toScheduleEntryResponse(entry);
    }

    async deleteEntry(id: number, user: AppUser): Promise<void> {
        const entry = await this.ensureEntryExists(id);
        this.ensureUserCanAccessDepartment(user, entry.department.slug);

        await scheduleRepository.deleteEntry(id);
    }

    private async ensureDepartmentExists(slug: string) {
        const department = await scheduleRepository.findDepartmentBySlug(slug);
        if (department && department.active === 1) return department;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Dział nie istnieje.',
        );
    }

    private async ensureEntryExists(id: number) {
        const entry = await scheduleRepository.findEntryById(id);
        if (entry) return entry;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Wpis grafiku nie istnieje.',
        );
    }

    private ensureUserCanAccessDepartment(user: AppUser, departmentSlug: string): void {
        const allowedSlugs = user.department === allDepartments
            ? undefined
            : user.access.departments.map((department) => department.departmentSlug);

        if (!allowedSlugs || allowedSlugs.includes(departmentSlug)) {
            return;
        }

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak uprawnień do grafiku tego działu.',
        );
    }
}
