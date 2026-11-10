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
    async getTriggers(query: GetDriverTriggersQuery): Promise<DriverTriggerResponse[]> {
        return (await driverTriggersRepository.findTriggers(query)).map(toDriverTriggerResponse);
    }

    async getTrigger(id: number): Promise<DriverTriggerResponse> {
        return toDriverTriggerResponse(await this.ensureTriggerExists(id));
    }

    async addTrigger(input: AddDriverTriggerRequest): Promise<DriverTriggerResponse> {
        await this.ensureTriggerIsValid(input);
        return toDriverTriggerResponse(await driverTriggersRepository.createTrigger(input));
    }

    async patchTrigger(id: number, input: PatchDriverTriggerRequest): Promise<DriverTriggerResponse> {
        const current = await this.ensureTriggerExists(id);
        await this.ensureTriggerIsValid({ ...current, ...input });
        return toDriverTriggerResponse(await driverTriggersRepository.updateTrigger(id, input));
    }

    async deleteTrigger(id: number): Promise<void> {
        await this.ensureTriggerExists(id);
        await driverTriggersRepository.deactivateTrigger(id);
    }

    private async ensureTriggerExists(id: number) {
        const trigger = await driverTriggersRepository.findTriggerById(id);
        if (trigger) return trigger;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Trigger nie istnieje.');
    }

    private async ensureTriggerIsValid(input: AddDriverTriggerRequest): Promise<void> {
        if ((input.pickupWarehouseId === null) === (input.pickupProductionSiteId === null)) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dokładnie jedną lokalizację odbioru.');
        }
        if ((input.deliveryWarehouseId === null) === (input.deliveryProductionSiteId === null)) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dokładnie jedną lokalizację dostawy.');
        }
        if (
            (input.pickupWarehouseId !== null && input.pickupWarehouseId === input.deliveryWarehouseId) ||
            (input.pickupProductionSiteId !== null && input.pickupProductionSiteId === input.deliveryProductionSiteId)
        ) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Lokalizacje odbioru i dostawy muszą być różne.');
        }
        if (input.maxPallets === null && input.maxWeightKg === null) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Podaj limit liczby palet lub wagi.');
        }

        const { department, contractor, warehouses, productionSites } = await driverTriggersRepository.findTriggerReferences(input);
        if (!department) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Dział nie istnieje.');
        }
        if (input.contractorId !== null && !contractor) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Kontrahent nie istnieje.');
        }
        const warehouseIds = [input.pickupWarehouseId, input.deliveryWarehouseId].filter((id) => id !== null);
        const productionSiteIds = [input.pickupProductionSiteId, input.deliveryProductionSiteId].filter((id) => id !== null);
        if (
            warehouseIds.some((id) => !warehouses.some((warehouse) => warehouse.id === id)) ||
            productionSiteIds.some((id) => !productionSites.some((site) => site.id === id))
        ) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Lokalizacja odbioru lub dostawy nie istnieje.');
        }
        if (input.active && (department.active !== 1 || contractor?.active === false || warehouses.some((warehouse) => warehouse.active !== 1))) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Aktywny trigger wymaga aktywnego działu, kontrahenta i lokalizacji.');
        }
    }
}
