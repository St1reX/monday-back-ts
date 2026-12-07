import type { AppUser } from '../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import moment from '../../shared/utils/date/formatDate.js';
import {
    assertDepartmentAccess,
    getAccessibleDepartmentSlugs,
} from '../../shared/access/access.service.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import {
    toScheduleDepartmentResponse,
    toScheduleEntryResponse,
} from './mappers/schedule.mapper.js';
import { ScheduleRepository } from './repository/schedule.repository.js';
import type {
    AddScheduleEntryRequest,
    GetScheduleEntriesQuery,
    PatchScheduleEntryRequest,
} from './types/requests/schedule.request.types.js';
import type {
    ScheduleDepartmentResponse,
    ScheduleEntryResponse,
} from './types/responses/schedule.response.types.js';

const scheduleRepository = new ScheduleRepository();

export class ScheduleService {
    /** Zwraca aktywne działy przypisane użytkownikowi, uporządkowane według nazwy i ID. */
    async getDepartments(user: AppUser): Promise<ScheduleDepartmentResponse[]> {
        const departmentSlugs = getAccessibleDepartmentSlugs(user);
        const departments =
            await scheduleRepository.findAccessibleDepartments(departmentSlugs);

        return departments.map(toScheduleDepartmentResponse);
    }

    /**
     * Zwraca wpisy grafiku z działów dostępnych użytkownikowi, opcjonalnie dla jednego działu i zakresu dni włącznie.
     * Granice dni normalizuje do północy UTC; wyniki porządkuje według dnia, minut rozpoczęcia, nazwy maszyny i ID.
     */
    async getEntries(
        query: GetScheduleEntriesQuery,
        user: AppUser,
    ): Promise<ScheduleEntryResponse[]> {
        if (query.departmentSlug) {
            assertDepartmentAccess(user, { department: query.departmentSlug });
        }

        const entries = await scheduleRepository.findEntries({
            departmentSlug: query.departmentSlug,
            from: query.from
                ? moment.utc(query.from).startOf('day').toDate()
                : undefined,
            to: query.to
                ? moment.utc(query.to).startOf('day').toDate()
                : undefined,
        });
        const allowedSlugs = getAccessibleDepartmentSlugs(user);

        return entries
            .filter(
                (entry) =>
                    !allowedSlugs ||
                    allowedSlugs.includes(entry.department.slug),
            )
            .map(toScheduleEntryResponse);
    }

    /**
     * Tworzy wpis grafiku w aktywnym dziale po sprawdzeniu przypisania użytkownika do tego działu.
     * Dzień zapisuje jako północ UTC, a timeMinutes jako sortOrder określający porę rozpoczęcia wpisu.
     */
    async addEntry(
        input: AddScheduleEntryRequest,
        user: AppUser,
    ): Promise<ScheduleEntryResponse> {
        assertDepartmentAccess(user, {
            department: input.departmentSlug,
            level: accessLevels.write,
        });
        const department = await this.ensureDepartmentExists(
            input.departmentSlug,
        );

        const entry = await scheduleRepository.createEntry({
            departmentId: department.id,
            workDate: moment.utc(input.workDate).startOf('day').toDate(),
            machineName: input.machineName,
            personName: input.personName,
            sortOrder: input.timeMinutes,
        });

        return toScheduleEntryResponse(entry);
    }

    /**
     * Aktualizuje wpis po sprawdzeniu dostępu do obecnego działu; przeniesienie wymaga także dostępu do nowego aktywnego działu.
     * Przesłany dzień normalizuje do północy UTC, a timeMinutes zapisuje jako sortOrder.
     */
    async patchEntry(
        id: number,
        input: PatchScheduleEntryRequest,
        user: AppUser,
    ): Promise<ScheduleEntryResponse> {
        const currentEntry = await this.ensureEntryExists(id);
        assertDepartmentAccess(user, {
            department: currentEntry.department.slug,
            level: accessLevels.write,
        });

        let departmentId: number | undefined;
        if (
            input.departmentSlug &&
            input.departmentSlug !== currentEntry.department.slug
        ) {
            assertDepartmentAccess(user, {
                department: input.departmentSlug,
                level: accessLevels.write,
            });
            const department = await this.ensureDepartmentExists(
                input.departmentSlug,
            );
            departmentId = department.id;
        }

        const entry = await scheduleRepository.updateEntry(id, {
            departmentId,
            workDate: input.workDate
                ? moment.utc(input.workDate).startOf('day').toDate()
                : undefined,
            machineName: input.machineName,
            personName: input.personName,
            sortOrder: input.timeMinutes,
        });

        return toScheduleEntryResponse(entry);
    }

    /** Trwale usuwa istniejący wpis grafiku po sprawdzeniu przypisania użytkownika do jego działu. */
    async deleteEntry(id: number, user: AppUser): Promise<void> {
        const entry = await this.ensureEntryExists(id);
        assertDepartmentAccess(user, {
            department: entry.department.slug,
            level: accessLevels.write,
        });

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
}
