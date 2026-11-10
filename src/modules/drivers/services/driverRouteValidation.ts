import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AddManualDriverTransportRequest } from '../types/requests/driverTransports.request.types.js';

type DriverRoute = Pick<AddManualDriverTransportRequest,
    'pickupWarehouseId' | 'pickupProductionSiteId' | 'deliveryWarehouseId' | 'deliveryProductionSiteId'>;

export function validateDriverRoute(input: DriverRoute): void {
    if ((input.pickupWarehouseId === null) === (input.pickupProductionSiteId === null)) {
        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dokładnie jedną lokalizację odbioru.');
    }
    if ((input.deliveryWarehouseId === null) === (input.deliveryProductionSiteId === null)) {
        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz dokładnie jedną lokalizację dostawy.');
    }
    if ((input.pickupWarehouseId !== null && input.pickupWarehouseId === input.deliveryWarehouseId) ||
        (input.pickupProductionSiteId !== null && input.pickupProductionSiteId === input.deliveryProductionSiteId)) {
        throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Lokalizacje odbioru i dostawy muszą być różne.');
    }
}
