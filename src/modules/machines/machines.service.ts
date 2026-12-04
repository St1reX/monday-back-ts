import { MachineType } from '@prisma/client';

import moment from '../../shared/utils/date/formatDate.js';
import {
    toLaserOrderItemQueueResponse,
    toLaserShortageQueueResponse,
} from './mappers/laserQueue.mapper.js';
import type { LaserQueueItemResponse } from './types/responses/machines.response.types.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { toMachineResponse } from './mappers/machine.mapper.js';
import {
    MachinesRepository,
    type MachineWithProductionSite,
} from './repository/machines.repository.js';
import { LocationsRepository } from '../locations/repository/locations.repository.js';
import type {
    AddMachineRequest,
    PatchMachineRequest,
    GetMachinesQuery,
} from './types/requests/machines.request.types.js';
import type { MachineResponse } from './types/responses/machines.response.types.js';

const machinesRepository = new MachinesRepository();
const locationsRepository = new LocationsRepository();

export class MachinesService {
    /** Zwraca maszyny z zakładami produkcyjnymi według filtrów typu i aktywności oraz kolejności i nazwy. */
    async getMachines(query: GetMachinesQuery): Promise<MachineResponse[]> {
        const machines = await machinesRepository.findMachines(query);

        return machines.map(toMachineResponse);
    }

    /** Zwraca maszynę z zakładem produkcyjnym, także gdy jest nieaktywna; brak rekordu zgłasza jako błąd. */
    async getMachine(id: number): Promise<MachineResponse> {
        const machine = await this.ensureMachineExists(id);

        return toMachineResponse(machine);
    }

    /** Tworzy maszynę z unikalną nazwą, przypisaną do istniejącego zakładu produkcyjnego. */
    async addMachine(input: AddMachineRequest): Promise<MachineResponse> {
        await this.ensureProductionSiteExists(input.productionSiteId);
        const existingMachine = await machinesRepository.findMachineByName(
            input.name,
        );
        if (existingMachine) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Maszyna o takiej nazwie już istnieje.',
            );
        }

        const machine = await machinesRepository.createMachine(input);

        return toMachineResponse(machine);
    }

    /**
     * Aktualizuje maszynę po sprawdzeniu nazwy i zakładu produkcyjnego; odrzuca puste żądanie.
     * Zmiana typu jest zabroniona, gdy maszyna ma powiązania, również archiwalne.
     */
    async patchMachine(
        id: number,
        input: PatchMachineRequest,
    ): Promise<MachineResponse> {
        const currentMachine = await this.ensureMachineExists(id);
        await this.ensureProductionSiteExists(input.productionSiteId ?? currentMachine.productionSiteId);

        if (input.type !== undefined && input.type !== currentMachine.type) {
            const usage = await machinesRepository.findMachineUsage(id);
            if (usage && Object.values(usage._count).some((count) => count > 0)) {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Nie można zmienić typu maszyny z istniejącymi powiązaniami, również archiwalnymi.');
            }
        }

        if (Object.keys(input).length === 0) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie podano danych do aktualizacji maszyny.',
            );
        }

        if (input.name && input.name !== currentMachine.name) {
            const existingMachine = await machinesRepository.findMachineByName(
                input.name,
            );
            if (existingMachine) {
                throw new AppError(
                    ErrorNames.CONFLICT,
                    409,
                    'Maszyna o takiej nazwie już istnieje.',
                );
            }
        }

        const machine = await machinesRepository.updateMachine(id, input);

        return toMachineResponse(machine);
    }

    /** Dezaktywuje maszynę, zachowując jej rekord i istniejące powiązania. */
    async deleteMachine(id: number): Promise<void> {
        await this.ensureMachineExists(id);
        await machinesRepository.deactivateMachine(id);
    }

    /**
     * Łączy oczekujące pozycje zamówień i braki przypisane do aktywnego lasera.
     * Zwraca wspólną kolejkę od najnowszej aktualizacji, bez pozycji już wyciętych.
     */
    async getLaserOrders(laserId: number): Promise<LaserQueueItemResponse[]> {
        await this.ensureActiveLaserExists(laserId);

        const [items, shortages] = await Promise.all([
            machinesRepository.findQueuedOrderItems(laserId),
            machinesRepository.findQueuedShortages(laserId),
        ]);

        return [
            ...items.map(toLaserOrderItemQueueResponse),
            ...shortages.map(toLaserShortageQueueResponse),
        ].sort((first, second) =>
            second.updatedAt.localeCompare(first.updatedAt),
        );
    }

    /**
     * Zwraca historię również nieaktywnego lasera: pozycje wycięte oraz braki wycięte lub ukończone w ostatnich dniach.
     * Uwzględnia archiwum i sortuje malejąco po dacie cięcia, a przy jej braku po dacie aktualizacji.
     */
    async getLaserHistory(
        laserId: number,
        days: number,
    ): Promise<LaserQueueItemResponse[]> {
        await this.ensureMachineIsLaser(laserId);

        const cutoffDate = moment().subtract(days, 'days').toDate();

        const [items, shortages] = await Promise.all([
            machinesRepository.findOrderItemHistory(laserId, cutoffDate),
            machinesRepository.findShortageHistory(laserId, cutoffDate),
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

    private async ensureActiveLaserExists(id: number): Promise<MachineWithProductionSite> {
        const laser = await this.ensureMachineIsLaser(id);
        if (laser.active) return laser;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Laser nie istnieje.',
        );
    }

    private async ensureMachineIsLaser(id: number): Promise<MachineWithProductionSite> {
        const machine = await this.ensureMachineExists(id);
        if (machine.type !== MachineType.LASER) {
            throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Ta operacja wymaga maszyny typu LASER.');
        }
        return machine;
    }

    private async ensureProductionSiteExists(id: number | null): Promise<void> {
        if (id === null) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz oddział produkcji dla maszyny.');
        }

        const productionSite = await locationsRepository.findProductionSiteById(id);
        if (productionSite) return;

        throw new AppError(ErrorNames.BAD_REQUEST, 400, 'Oddział produkcji nie istnieje.');
    }

    private async ensureMachineExists(id: number): Promise<MachineWithProductionSite> {
        const machine = await machinesRepository.findMachineById(id);
        if (machine) return machine;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Maszyna nie istnieje.',
        );
    }
}
