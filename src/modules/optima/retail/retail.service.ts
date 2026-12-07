import { Prisma } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { BaseLinkerClient } from '../../../infrastructure/integrations/baselinker/baselinker.client.js';
import { RetailRepository } from './repository/retail.repository.js';
import type { RetailStockRequest } from './types/retail.request.types.js';

const retailRepository = new RetailRepository();
const baseLinkerClient = new BaseLinkerClient();

export class RetailService {
    /**
     * Pobiera potwierdzone zamówienie BaseLinker, sumuje ilości według SKU i transakcyjnie odejmuje je od lokalnych stanów.
     * Pomija SKU spoza katalogu, a stan null traktuje jako zero; przekroczenie zakresu liczby całkowitej zgłasza jako błąd.
     * Nie zapisuje informacji o obsłużeniu zamówienia — kolejne wywołanie ponownie odejmuje jego ilości.
     */
    async subtractStock(input: RetailStockRequest): Promise<void> {
        const order = await baseLinkerClient.getOrderDetailsById(input.order);
        if (!order) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nie znaleziono potwierdzonego zamówienia BaseLinker.');
        }
        if (!order.products.length) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Zamówienie BaseLinker nie zawiera produktów.');
        }

        const quantitiesBySku = new Map<string, number>();
        for (const { skuCode, quantity } of order.products) {
            const totalQuantity = (quantitiesBySku.get(skuCode) ?? 0) + quantity;
            if (totalQuantity > 2_147_483_647) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, `Łączna ilość SKU ${skuCode} przekracza dopuszczalny zakres.`);
            }
            quantitiesBySku.set(skuCode, totalQuantity);
        }
        const products = [...quantitiesBySku].map(([skuCode, quantity]) => ({ skuCode, quantity }));

        try {
            await retailRepository.subtractStock(products);
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2020') {
                    throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wynikowy stan produktu przekracza dopuszczalny zakres.');
                }
            }
            throw error;
        }
    }
}
