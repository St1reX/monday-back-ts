import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toPublicWarehouseOrderResponse } from '../mappers/warehousePublic.mapper.js';
import { WarehousePublicRepository } from '../repository/warehousePublic.repository.js';
import type { PublicWarehouseOrderResponse } from '../types/responses/warehousePublic.response.types.js';

const warehousePublicRepository = new WarehousePublicRepository();

export class WarehousePublicService {
    /** Zwraca publiczny widok zamówienia po tokenie zamienionym na małe litery; brak zamówienia zgłasza jako błąd. */
    async getOrder(publicToken: string): Promise<PublicWarehouseOrderResponse> {
        const order = await warehousePublicRepository.findOrderByPublicToken(publicToken.toLowerCase());

        if (order) return toPublicWarehouseOrderResponse(order);

        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono zamówienia magazynowego.');
    }
}
