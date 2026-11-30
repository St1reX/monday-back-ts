import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { OptimaBridgeClient } from '../../../infrastructure/integrations/optima-bridge/optima-bridge.client.js';
import { getAccessibleDepartmentSlugs } from '../../../shared/access/access.service.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { PWPRepository } from './repository/pwp.repository.js';
import type { PWPStockRequest } from './types/pwp.request.types.js';

const pwpRepository = new PWPRepository();
const optimaBridgeClient = new OptimaBridgeClient();

export class PWPService {
    PWPAdd(input: PWPStockRequest, user: AppUser) {
        return this.updateStock(input, 'add', user);
    }

    PWPSet(input: PWPStockRequest, user: AppUser) {
        return this.updateStock(input, 'set', user);
    }

    private async updateStock(input: PWPStockRequest, operation: 'add' | 'set', user: AppUser) {
        const departmentSlugs = getAccessibleDepartmentSlugs(user);
        const products = await pwpRepository.findAccessibleProducts(
            input.products.map(({ productId }) => productId),
            departmentSlugs,
        );
        if (products.length !== input.products.length) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Co najmniej jeden produkt jest niedostępny.');
        }

        const productsById = new Map(products.map((product) => [product.id, product]));
        const items = input.products.map(({ productId, quantity }) => {
            const product = productsById.get(productId)!;
            if (operation === 'add' && (product.currentStock ?? 0) + quantity > 2_147_483_647) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wynikowy stan produktu przekracza dopuszczalny zakres.');
            }
            if (!product.skuCode.trim()) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, `Produkt ${productId} nie ma SKU.`);
            }
            return { sku: product.skuCode, quantity };
        });

        const idempotencyKey = `monday-pwp-${operation}-${randomUUID()}`;
        await optimaBridgeClient.updateStock(operation, items, idempotencyKey);

        try {
            return await pwpRepository.updateStock(input.products, operation, departmentSlugs);
        } catch (error) {
            const localSaveError = new AppError(
                ErrorNames.DATABASE_ERROR,
                500,
                'optima-bridge wykonał PWP, ale zapis lokalnego stanu nie powiódł się. Wymagane jest uzgodnienie stanów przed ponowieniem.',
                true,
                {
                    idempotencyKey,
                    operation,
                    productIds: input.products.map(({ productId }) => productId),
                    ...(error instanceof Prisma.PrismaClientKnownRequestError ? { prismaCode: error.code } : {}),
                },
            );
            localSaveError.cause = error;
            throw localSaveError;
        }
    }
}
