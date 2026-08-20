import { AppError, ErrorNames } from '../../errors/errors.js';
import { toLaserResponse } from './mappers/laser.mapper.js';
import { LasersRepository } from './repository/lasers.repository.js';
import type { AddLaserRequest, PatchLaserRequest } from './types/lasers.request.types.js';
import type { LaserResponse } from './types/lasers.response.types.js';

const lasersRepository = new LasersRepository();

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
        const existingLaser = await lasersRepository.findLaserByName(input.name);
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

    async patchLaser(id: number, input: PatchLaserRequest): Promise<LaserResponse> {
        const currentLaser = await this.ensureLaserExists(id);

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji lasera.',
            );
        }

        if (input.name && input.name !== currentLaser.name) {
            const existingLaser = await lasersRepository.findLaserByName(input.name);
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

    /**
     * Reserved for the old laser queue flow.
     * Not mounted in routes until orders, shortages and workflow statuses are rewritten.
     */
    async getLaserOrders(): Promise<never> {
        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser queue is not implemented in the TypeScript rewrite yet.',
        );
    }

    /**
     * Reserved for the old laser queue flow.
     * Not mounted in routes until workflow statuses are rewritten.
     */
    async getLaserStatuses(): Promise<never> {
        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser statuses are not implemented in the TypeScript rewrite yet.',
        );
    }

    /**
     * Reserved for the old laser queue flow.
     * Not mounted in routes until status updates are rewritten.
     */
    async updateLaserStatus(): Promise<never> {
        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser status updates are not implemented in the TypeScript rewrite yet.',
        );
    }

    /**
     * Reserved for the old laser queue flow.
     * Not mounted in routes until laser history is rewritten.
     */
    async getLaserHistory(): Promise<never> {
        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser history is not implemented in the TypeScript rewrite yet.',
        );
    }

    private async ensureLaserExists(id: number) {
        const laser = await lasersRepository.findLaserById(id);
        if (laser) return laser;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser nie istnieje.',
        );
    }
}
