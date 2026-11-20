import { Prisma } from '@prisma/client';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { getAccessibleDepartmentSlugs } from '../../../shared/access/access.service.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { PWPRepository } from './repository/pwp.repository.js';
import type { PWPStockRequest } from './types/pwp.request.types.js';

const pwpRepository = new PWPRepository();

export class PWPService {
    PWPAdd(input: PWPStockRequest, user: AppUser) {
        return this.updateStock(input, 'add', user);
    }

    PWPSet(input: PWPStockRequest, user: AppUser) {
        return this.updateStock(input, 'set', user);
    }

    private async updateStock(input: PWPStockRequest, operation: 'add' | 'set', user: AppUser) {
        try {
            return await pwpRepository.updateStock(input.products, operation, getAccessibleDepartmentSlugs(user));
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2025') {
                    throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Co najmniej jeden produkt jest niedostępny.');
                }
                if (error.code === 'P2020') {
                    throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wynikowy stan produktu przekracza dopuszczalny zakres.');
                }
            }
            throw error;
        }
    }
}
