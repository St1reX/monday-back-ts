import { AppError, ErrorNames } from '../../errors/errors.js';
import { toStatusResponse } from './mappers/status.mapper.js';
import { StatusesRepository } from './repository/statuses.repository.js';
import type {
    GetStatusesQuery,
    PatchStatusColorRequest,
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

    async patchStatusColor(id: number, input: PatchStatusColorRequest): Promise<StatusResponse> {
        await this.ensureStatusExists(id);
        const status = await statusesRepository.updateStatusColor(id, input);

        return toStatusResponse(status);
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
