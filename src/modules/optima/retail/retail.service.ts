import { Prisma } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { RetailRepository } from './repository/retail.repository.js';
import type { RetailStockRequest } from './types/retail.request.types.js';

const retailRepository = new RetailRepository();

export class RetailService {
    async subtractStock(input: RetailStockRequest): Promise<void> {
        try {
            await retailRepository.subtractStock(input.products);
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
