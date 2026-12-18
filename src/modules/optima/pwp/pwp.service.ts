import { OptimaBridgePwpKind, OptimaBridgePwpState, type Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { env } from '../../../config/env.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { getAccessibleDepartmentSlugs } from '../../../shared/access/access.service.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { PWPRepository } from './repository/pwp.repository.js';
import type { ListPwpQuery, PWPStockRequest } from './types/pwp.request.types.js';
import type { PWPPageResponse, PWPResponse } from './types/pwp.response.types.js';
import { wakePwpWorker } from './worker/pwp.worker.js';

const pwpRepository = new PWPRepository();

type PwpOptions = { user: AppUser; updateLocalStock?: true } | { updateLocalStock: false; transaction: Prisma.TransactionClient };

export class PWPService {
    /** Zwraca stronę lokalnej historii PWP od najnowszych, obejmując tylko operacje ze wszystkimi działami dostępnymi użytkownikowi. */
    async listPwp(query: ListPwpQuery, user: AppUser): Promise<PWPPageResponse> {
        const { items, total } = await pwpRepository.findPwpPage(query, getAccessibleDepartmentSlugs(user));

        return { items, total, page: query.page, pageSize: query.pageSize };
    }

    /** Zwraca lokalnie zapisany status i pozycje PWP; brak operacji lub dostępów do któregokolwiek jej działu zgłasza jako 404. */
    async getPwp(operationId: string, user: AppUser): Promise<PWPResponse> {
        const pwp = await pwpRepository.findPwp(operationId);
        const accessibleDepartments = getAccessibleDepartmentSlugs(user);
        if (!pwp || !pwp.departmentSlugs.every((slug) => accessibleDepartments.includes(slug))) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'PWP jest niedostępne.');
        }
        const { departmentSlugs, ...response } = pwp;
        return response;
    }

    PWPAdd(input: PWPStockRequest, options: PwpOptions) {
        return this.queueOperation(input, OptimaBridgePwpKind.add, options);
    }

    /** Kolejkuje ustawienie stanów PWP; zwraca potwierdzenie przyjęcia, a stan lokalny ustawia dopiero po potwierdzonym Completed. */
    PWPSet(input: PWPStockRequest, user: AppUser) {
        return this.queueOperation(input, OptimaBridgePwpKind.set, { user });
    }

    private async queueOperation(input: PWPStockRequest, kind: OptimaBridgePwpKind, options: PwpOptions) {
        const warehouseCode = env.OPTIMA_BRIDGE_WAREHOUSE_CODE;
        if (!warehouseCode) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje konfiguracji OPTIMA_BRIDGE_WAREHOUSE_CODE.');
        }
        const departmentSlugs = options.updateLocalStock === false ? undefined : getAccessibleDepartmentSlugs(options.user);
        const transaction = options.updateLocalStock === false ? options.transaction : undefined;
        const products = await pwpRepository.findProducts(
            input.products.map(({ productId }) => productId),
            departmentSlugs,
            transaction,
        );
        if (products.length !== input.products.length) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Co najmniej jeden produkt jest niedostępny.');
        }

        const productsById = new Map(products.map((product) => [product.id, product]));
        const items = input.products.map(({ productId, quantity }) => {
            const product = productsById.get(productId)!;
            if (departmentSlugs && kind === OptimaBridgePwpKind.add && (product.currentStock ?? 0) + quantity > 2_147_483_647) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wynikowy stan produktu przekracza dopuszczalny zakres.');
            }
            if (!product.skuCode.trim()) {
                throw new AppError(ErrorNames.VALIDATION_ERROR, 422, `Produkt ${productId} nie ma SKU.`);
            }
            return { productId, skuCode: product.skuCode, model: product.model, quantity };
        });

        const queued = await pwpRepository.createPwp({
            operationId: randomUUID(),
            kind,
            state: OptimaBridgePwpState.Queued,
            warehouseCode,
            updateLocalStock: options.updateLocalStock !== false,
            departmentSlugs: [...new Set(products.map((product) => product.department.slug))],
            nextAttemptAt: new Date(),
            items: { create: items },
        }, transaction);
        if (!transaction) wakePwpWorker();
        return queued;
    }
}
