import { AppError, ErrorNames } from '../../errors/errors.js';
import { toStatusResponse } from './mappers/status.mapper.js';
import { StatusesRepository } from './repository/statuses.repository.js';
import type {
    AddStatusRequest,
    GetStatusesQuery,
    PatchStatusRequest,
} from './types/requests/statuses.request.types.js';
import type { StatusResponse } from './types/responses/statuses.response.types.js';

const statusesRepository = new StatusesRepository();

export class StatusesService {
    async getStatuses(query: GetStatusesQuery): Promise<StatusResponse[]> {
        const statuses = await statusesRepository.findStatuses(query);

        return statuses.map(toStatusResponse);
    }

    async getStatus(id: number): Promise<StatusResponse> {
        const status = await this.ensureStatusExists(id);

        return toStatusResponse(status);
    }

    async addStatus(input: AddStatusRequest): Promise<StatusResponse> {
        await this.ensureDepartmentExists(input.departmentId);
        await this.ensureStatusCodeIsAvailable(input);

        const status = await statusesRepository.createStatus(input);

        return toStatusResponse(status);
    }

    async patchStatus(id: number, input: PatchStatusRequest): Promise<StatusResponse> {
        const currentStatus = await this.ensureStatusExists(id);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji statusu.',
            );
        }

        await this.ensureDepartmentExists(input.departmentId);

        const shouldCheckStatusCode = Boolean(
            (input.scope && input.scope !== currentStatus.scope) ||
            (input.code && input.code !== currentStatus.code) ||
            (input.departmentId !== undefined && input.departmentId !== currentStatus.departmentId),
        );

        if (shouldCheckStatusCode) {
            await this.ensureStatusCodeIsAvailable({
                scope: input.scope || currentStatus.scope,
                code: input.code || currentStatus.code,
                departmentId: input.departmentId === undefined
                    ? currentStatus.departmentId
                    : input.departmentId,
            });
        }

        const status = await statusesRepository.updateStatus(id, input);

        return toStatusResponse(status);
    }

    async deleteStatus(id: number): Promise<void> {
        await this.ensureStatusExists(id);
        await statusesRepository.deactivateStatus(id);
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

    private async ensureDepartmentExists(departmentId?: number | null): Promise<void> {
        if (!departmentId) return;

        const exists = await statusesRepository.departmentExists(departmentId);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Dział nie istnieje.',
        );
    }

    private async ensureStatusCodeIsAvailable(input: {
        scope: string;
        code: string;
        departmentId?: number | null;
    }): Promise<void> {
        const existingStatus = await statusesRepository.findStatusByScopeCode(input);
        if (!existingStatus) return;

        throw new AppError(
            ErrorNames.CONFLICT,
            409,
            'Status o takim kodzie już istnieje w tym zakresie.',
        );
    }
}
