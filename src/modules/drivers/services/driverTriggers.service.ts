

import { driverTransportTypes } from '../constants/drivers.const.js';
import { broadcastDriverTriggersChanged } from '../sockets/driversSockets.js';
import { validateDriverRoute } from '../utils/driverRouteValidation.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toDriverTriggerResponse } from '../mappers/driverTrigger.mapper.js';
import { DriverTriggersRepository } from '../repository/driverTriggers.repository.js';
import type {
    AddDriverTriggerRequest,
    GetDriverTriggersQuery,
    PatchDriverTriggerRequest,
} from '../types/requests/driverTriggers.request.types.js';
import type { DriverTriggerResponse } from '../types/responses/driverTriggers.response.types.js';

const driverTriggersRepository = new DriverTriggersRepository();

export class DriverTriggersService {
    /** Zwraca reguły automatycznego tworzenia transportów według filtrów zapytania. */
    async getTriggers(query: GetDriverTriggersQuery): Promise<DriverTriggerResponse[]> {
        return (await driverTriggersRepository.findTriggers(query)).map(toDriverTriggerResponse);
    }

    /** Zwraca regułę, także nieaktywną; brak wskazanego rekordu zgłasza jako błąd. */
    async getTrigger(id: number): Promise<DriverTriggerResponse> {
        return toDriverTriggerResponse(await this.ensureTriggerExists(id));
    }

    /** Tworzy regułę po sprawdzeniu trasy, typu, limitów, harmonogramu i powiązań; wysyła socket zmiany reguł. */
    async addTrigger(input: AddDriverTriggerRequest): Promise<DriverTriggerResponse> {
        await this.ensureTriggerIsValid(input);
        const trigger = await driverTriggersRepository.createTrigger(input);
        broadcastDriverTriggersChanged();
        return toDriverTriggerResponse(trigger);
    }

    /**
     * Aktualizuje regułę po walidacji jej docelowej konfiguracji i wysyła socket zmiany reguł.
     * Zmiana poza nazwą i priorytetem resetuje ostatni termin harmonogramu i zapisuje datę zmiany konfiguracji.
     */
    async patchTrigger(id: number, input: PatchDriverTriggerRequest): Promise<DriverTriggerResponse> {
        const current = await this.ensureTriggerExists(id);
        await this.ensureTriggerIsValid({ ...current, ...input });
        const scheduleChanged = Object.entries(input).some(
            ([key, value]) =>
                key !== 'name' &&
                key !== 'priority' &&
                JSON.stringify(current[key as keyof typeof current]) !== JSON.stringify(value),
        );
        const trigger = await driverTriggersRepository.updateTrigger(id, {
            ...input,
            ...(scheduleChanged ? { scheduleChangedAt: new Date(), lastScheduledSlot: null } : {}),
        });
        broadcastDriverTriggersChanged();
        return toDriverTriggerResponse(trigger);
    }

    /** Dezaktywuje regułę, zachowując jej rekord, i powiadamia odbiorców socketem. */
    async deleteTrigger(id: number): Promise<void> {
        await this.ensureTriggerExists(id);
        await driverTriggersRepository.deactivateTrigger(id);
        broadcastDriverTriggersChanged();
    }

    private async ensureTriggerExists(id: number) {
        const trigger = await driverTriggersRepository.findTriggerById(id);
        if (trigger) return trigger;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Trigger nie istnieje.');
    }

    /**
     * Sprawdza trasę i powiązania oraz ograniczenia właściwe dla typu reguły i sposobu jej uruchamiania.
     * Aktywna reguła harmonogramowa wymaga dni i godzin, a reguła zatwierdzania palet limitu liczby lub wagi.
     */
    private async ensureTriggerIsValid(input: AddDriverTriggerRequest): Promise<void> {
        validateDriverRoute(input);
        if (input.type === driverTransportTypes.custom) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Transport custom można zlecić wyłącznie ręcznie, bez triggera.',
            );
        }
        if (!input.isCronTrigger && input.type !== driverTransportTypes.container) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Przy zatwierdzaniu palet można uruchamiać wyłącznie triggery typu container.',
            );
        }
        if (
            input.type === driverTransportTypes.container &&
            !input.isCronTrigger &&
            input.maxPallets === null &&
            input.maxWeightKg === null
        ) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj limit liczby palet lub wagi.');
        }

        if (input.isCronTrigger && input.active && (!input.scheduleDays.length || !input.scheduleTimes.length)) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Wybierz dni tygodnia i przynajmniej jedną godzinę uruchomienia.',
            );
        }
        if (input.type !== driverTransportTypes.cut_parts && input.departmentId === null) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dział.');
        }
        if (input.type !== driverTransportTypes.container && input.contractorId !== null) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Kontrahenta można wybrać tylko dla palet i skrzyń.');
        }
        if (input.type !== driverTransportTypes.cut_parts && input.laserId !== null) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Laser można wybrać tylko dla formatek.');
        }
        const { department, contractor, warehouses, productionSites, laser } =
            await driverTriggersRepository.findTriggerReferences(input);
        if (input.departmentId !== null && !department) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Dział nie istnieje.');
        }
        if (input.contractorId !== null && !contractor) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Kontrahent nie istnieje.');
        }
        if (
            input.type === driverTransportTypes.cut_parts &&
            (!laser || laser.productionSiteId === null || laser.productionSiteId !== input.pickupProductionSiteId)
        ) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz laser przypisany do lokalizacji odbioru.');
        }
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const productionSiteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter(
            (id) => id !== null,
        );
        if (
            warehouseIds.some((id) => !warehouses.some((warehouse) => warehouse.id === id)) ||
            productionSiteIds.some((id) => !productionSites.some((site) => site.id === id))
        ) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Lokalizacja odbioru lub dostawy nie istnieje.');
        }
        if (
            input.active &&
            ((department && department.active !== 1) ||
                laser?.active === false ||
                contractor?.active === false ||
                warehouses.some((warehouse) => warehouse.active !== 1))
        ) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Aktywny trigger wymaga aktywnego działu, kontrahenta i lokalizacji.',
            );
        }
    }
}
