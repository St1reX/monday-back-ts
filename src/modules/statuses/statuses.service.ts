import { randomUUID } from 'node:crypto';
import type { WorkflowStatus } from '@prisma/client';

import { statusScopes, editableStatusScopes } from './constants/statuses.const.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toStatusResponse } from './mappers/status.mapper.js';
import { StatusesRepository } from './repository/statuses.repository.js';
import type {
    CreateEditableStatusRequest,
    GetStatusesQuery,
    PatchEditableStatusRequest,
} from './types/requests/statuses.request.types.js';
import type { StatusResponse } from './types/responses/statuses.response.types.js';

const statusesRepository = new StatusesRepository();
const editableScopes = new Set<string>(editableStatusScopes);

export class StatusesService {
    /** Zwraca statusy według filtrów zakresu, działu i aktywności, uporządkowane według kolejności i ID. */
    async getStatuses(query: GetStatusesQuery): Promise<StatusResponse[]> {
        const statuses = await statusesRepository.findStatuses(query);

        return statuses.map(toStatusResponse);
    }

    /** Zwraca status niezależnie od jego aktywności; zgłasza błąd, jeśli status nie istnieje. */
    async getStatus(id: number): Promise<StatusResponse> {
        const status = await this.ensureStatusExists(id);

        return toStatusResponse(status);
    }

    /**
     * Tworzy globalny status braku albo status pozycji wskazanego działu z wygenerowanym kodem.
     * Sprawdza role biznesowe i ich konflikty; status archiwalny zapisuje również jako końcowy.
     */
    async createStatus(input: CreateEditableStatusRequest): Promise<StatusResponse> {
        await this.ensureEditableScope(input.scope);
        await this.ensureDepartmentConfiguration(input.scope, input.departmentId);
        await this.ensureRoleCombination(input);
        await this.ensureRoleConflictsAreResolved(null, {
            ...input,
            departmentId: input.departmentId ?? null,
            active: input.active,
            isCutStatus: input.isCutStatus ?? false,
            isTerminal: input.isArchiveStatus ? true : input.isTerminal ?? false,
            isArchiveStatus: input.isArchiveStatus ?? false,
        });

        const status = await statusesRepository.createStatus({
            ...input,
            departmentId: input.departmentId ?? null,
            isCutStatus: input.isCutStatus ?? false,
            isTerminal: input.isArchiveStatus ? true : input.isTerminal ?? false,
            isArchiveStatus: input.isArchiveStatus ?? false,
            code: `CUSTOM_${randomUUID().replaceAll('-', '').toUpperCase()}`,
        });

        return toStatusResponse(status);
    }

    /**
     * Edytuje konfigurowalny status braku lub pozycji działowej, sprawdzając konflikty ról.
     * Blokuje zmianę roli statusu użytego w historii oraz dezaktywację statusu używanego przez niearchiwalne rekordy.
     */
    async patchStatus(id: number, input: PatchEditableStatusRequest): Promise<StatusResponse> {
        const currentStatus = await this.ensureStatusExists(id);
        await this.ensureEditableScope(currentStatus.scope);
        this.ensureStatusCanBeConfigured(currentStatus);

        const nextStatus = {
            ...currentStatus,
            ...input,
            isTerminal: input.isArchiveStatus === true ? true : input.isTerminal ?? currentStatus.isTerminal,
        };

        await this.ensureRoleCombination(nextStatus);
        await this.ensureRoleChangeIsSafe(currentStatus, nextStatus);
        await this.ensureDeactivationIsSafe(currentStatus, nextStatus.active);
        await this.ensureRoleConflictsAreResolved(currentStatus, nextStatus);

        const status = await statusesRepository.updateStatus(id, {
            ...input,
            ...(input.isArchiveStatus === true ? { isTerminal: true } : {}),
        });

        return toStatusResponse(status);
    }

    /** Trwale usuwa konfigurowalny status wyłącznie wtedy, gdy nie jest używany, również w historii. */
    async deleteStatus(id: number): Promise<void> {
        const status = await this.ensureStatusExists(id);
        await this.ensureEditableScope(status.scope);
        this.ensureStatusCanBeConfigured(status);

        const usageCount = await statusesRepository.countStatusUsage(status, false);
        if (usageCount > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Nie można usunąć statusu używanego w historii. Zamiast tego go dezaktywuj.',
            );
        }

        await statusesRepository.deleteStatus(id);
    }

    private async ensureEditableScope(scope: string): Promise<void> {
        if (editableScopes.has(scope)) return;

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Edytować można wyłącznie statusy braków i pozycji działowych.',
        );
    }

    /** Statusy braków muszą być globalne, a statusy pozycji działowych wymagają istniejącego działu. */
    private async ensureDepartmentConfiguration(scope: string, departmentId: number | null | undefined): Promise<void> {
        if (scope === statusScopes.shortage && (departmentId === null || departmentId === undefined)) return;

        if (scope === statusScopes.department_item && departmentId) {
            const departmentExists = await statusesRepository.departmentExists(departmentId);
            if (departmentExists) return;

            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Dział nie istnieje.');
        }

        throw new AppError(
            ErrorNames.VALIDATION_ERROR,
            422,
            scope === statusScopes.shortage
                ? 'Statusy braków muszą być globalne.'
                : 'Status pozycji działowej wymaga wskazania działu.',
        );
    }

    private ensureStatusCanBeConfigured(status: WorkflowStatus): void {
        if (status.scope === statusScopes.shortage && status.departmentId === null) return;
        if (status.scope === statusScopes.department_item && status.departmentId !== null) return;

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Status poza właściwym zakresem konfiguracji nie może być edytowany.',
        );
    }

    /** Blokuje zmianę roli cięcia, ukończenia lub archiwizacji, jeśli status został już użyty. */
    private async ensureRoleChangeIsSafe(
        currentStatus: WorkflowStatus,
        nextStatus: { isCutStatus: boolean; isTerminal: boolean; isArchiveStatus: boolean },
    ): Promise<void> {
        const rolesChanged = currentStatus.isCutStatus !== nextStatus.isCutStatus
            || currentStatus.isTerminal !== nextStatus.isTerminal
            || currentStatus.isArchiveStatus !== nextStatus.isArchiveStatus;
        if (!rolesChanged) return;

        const usageCount = await statusesRepository.countStatusUsage(currentStatus, false);
        if (usageCount === 0) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Nie można zmienić roli biznesowej statusu używanego w historii.',
        );
    }

    /** Pozwala dezaktywować używany status dopiero po zmianie statusu lub archiwizacji powiązanych rekordów. */
    private async ensureDeactivationIsSafe(
        currentStatus: WorkflowStatus,
        nextActive: boolean | undefined,
    ): Promise<void> {
        if (!currentStatus.active || nextActive !== false) return;

        const activeUsageCount = await statusesRepository.countStatusUsage(currentStatus, true);
        if (activeUsageCount === 0) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Nie można dezaktywować statusu używanego przez aktywne rekordy. Najpierw je zarchiwizuj lub zmień im status.',
        );
    }

    /**
     * Przy aktywacji lub nadaniu nowej roli sprawdza jej zajęcie w tym samym zakresie i dziale.
     * Dla braków status archiwalny nie zajmuje roli zwykłego statusu końcowego.
     */
    private async ensureRoleConflictsAreResolved(
        currentStatus: WorkflowStatus | null,
        nextStatus: {
            scope: string;
            departmentId: number | null;
            active: boolean;
            isCutStatus: boolean;
            isTerminal: boolean;
            isArchiveStatus: boolean;
        },
    ): Promise<void> {
        if (!nextStatus.active) return;

        const roles: Array<['isCutStatus' | 'isTerminal' | 'isArchiveStatus', string]> = [
            ['isCutStatus', 'wycięty'],
            ['isTerminal', 'terminalny'],
            ['isArchiveStatus', 'archiwalny'],
        ];

        for (const [role, label] of roles) {
            if (role === 'isTerminal' && nextStatus.isArchiveStatus) continue;
            if (!nextStatus[role] || (currentStatus?.active && currentStatus[role])) continue;

            const conflictingStatus = await statusesRepository.findActiveRoleConflict(currentStatus ?? nextStatus, role);
            if (!conflictingStatus) continue;

            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                `Najpierw dezaktywuj status „${conflictingStatus.label}” z rolą „${label}”.`,
            );
        }
    }

    /** Odrzuca połączenie cięcia z ukończeniem oraz rolę archiwalną poza statusem braku. */
    private async ensureRoleCombination(input: {
        scope: string;
        isCutStatus?: boolean;
        isTerminal?: boolean;
        isArchiveStatus?: boolean;
    }): Promise<void> {
        if (input.isCutStatus && input.isTerminal) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Status wycięty nie może być terminalny.');
        }

        if (input.scope !== statusScopes.shortage && input.isArchiveStatus) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Status archiwalny dotyczy wyłącznie braków.');
        }
    }

    private async ensureStatusExists(id: number) {
        const status = await statusesRepository.findStatusById(id);
        if (status) return status;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Status nie istnieje.',
        );
    }
}
