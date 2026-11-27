import { AppError, ErrorNames } from '../../errors/errors.js';
import moment from '../../shared/utils/date/formatDate.js';
import { toLaserResponse } from './mappers/laser.mapper.js';
import {
    toLaserOrderItemQueueResponse,
    toLaserShortageQueueResponse,
} from './mappers/laserQueue.mapper.js';
import { LasersRepository, type LaserWithProductionSite } from './repository/lasers.repository.js';
import { LocationsRepository } from '../locations/repository/locations.repository.js';
import type {
    AddLaserRequest,
    PatchLaserRequest,
} from './types/requests/lasers.request.types.js';
import type {
    LaserQueueItemResponse,
    LaserResponse,
} from './types/responses/lasers.response.types.js';

const lasersRepository = new LasersRepository();
const locationsRepository = new LocationsRepository();

export class LasersService {
    async getLasers(): Promise<LaserResponse[]> {
        const lasers = await lasersRepository.findLasers();

        return lasers.map(toLaserResponse);
    }

    async getLaser(id: number): Promise<LaserResponse> {
        const laser = await this.ensureLaserExists(id);

        return toLaserResponse(laser);
    }

    async addLaser(input: AddLaserRequest): Promise<LaserResponse> {
        await this.ensureProductionSiteExists(input.productionSiteId);
        const existingLaser = await lasersRepository.findLaserByName(
            input.name,
        );
        if (existingLaser) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Laser o takiej nazwie już istnieje.',
            );
        }

        const laser = await lasersRepository.createLaser(input);

        return toLaserResponse(laser);
    }

    async patchLaser(
        id: number,
        input: PatchLaserRequest,
    ): Promise<LaserResponse> {
        const currentLaser = await this.ensureLaserExists(id);
        await this.ensureProductionSiteExists(input.productionSiteId);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji lasera.',
            );
        }

        if (input.name && input.name !== currentLaser.name) {
            const existingLaser = await lasersRepository.findLaserByName(
                input.name,
            );
            if (existingLaser) {
                throw new AppError(
                    ErrorNames.CONFLICT,
                    409,
                    'Laser o takiej nazwie już istnieje.',
                );
            }
        }

        const laser = await lasersRepository.updateLaser(id, input);

        return toLaserResponse(laser);
    }

    async deleteLaser(id: number): Promise<void> {
        await this.ensureLaserExists(id);
        await lasersRepository.deactivateLaser(id);
    }

    async getLaserOrders(laserId: number): Promise<LaserQueueItemResponse[]> {
        await this.ensureActiveLaserExists(laserId);

        const [items, shortages] = await Promise.all([
            lasersRepository.findQueuedOrderItems(laserId),
            lasersRepository.findQueuedShortages(laserId),
        ]);

        return [
            ...items.map(toLaserOrderItemQueueResponse),
            ...shortages.map(toLaserShortageQueueResponse),
        ].sort((first, second) =>
            second.updatedAt.localeCompare(first.updatedAt),
        );
    }

    async getLaserHistory(
        laserId: number,
        days: number,
    ): Promise<LaserQueueItemResponse[]> {
        await this.ensureActiveLaserExists(laserId);

        const cutoffDate = moment().subtract(days, 'days').toDate();

        const [items, shortages] = await Promise.all([
            lasersRepository.findOrderItemHistory(laserId, cutoffDate),
            lasersRepository.findShortageHistory(laserId, cutoffDate),
        ]);

        return [
            ...items.map(toLaserOrderItemQueueResponse),
            ...shortages.map(toLaserShortageQueueResponse),
        ].sort((first, second) =>
            (second.cutAt || second.updatedAt).localeCompare(
                first.cutAt || first.updatedAt,
            ),
        );
    }

    private async ensureActiveLaserExists(id: number): Promise<LaserWithProductionSite> {
        const laser = await this.ensureLaserExists(id);
        if (laser.active) return laser;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser nie istnieje.',
        );
    }

    private async ensureProductionSiteExists(id: number | null | undefined): Promise<void> {
        if (id === null || id === undefined) return;

        const productionSite = await locationsRepository.findProductionSiteById(id);
        if (productionSite) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Oddział produkcji nie istnieje.');
    }

    private async ensureLaserExists(id: number): Promise<LaserWithProductionSite> {
        const laser = await lasersRepository.findLaserById(id);
        if (laser) return laser;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser nie istnieje.',
        );
    }
}
