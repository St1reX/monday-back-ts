import { OptimaBridgePwpKind, OptimaBridgePwpState } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { env } from '../../../config/env.js';
import { errorLogger } from '../../../config/logger/errorLogger.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { OptimaBridgeClient } from '../../../infrastructure/integrations/optima-bridge/optima-bridge.client.js';
import { getAccessibleDepartmentSlugs } from '../../../shared/access/access.service.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { PWPRepository } from './repository/pwp.repository.js';
import type { ListPwpQuery, PWPStockRequest } from './types/pwp.request.types.js';
import type { PWPPageResponse, PWPResponse } from './types/pwp.response.types.js';

const pwpRepository = new PWPRepository();
const optimaBridgeClient = new OptimaBridgeClient();

type PwpOptions = { user: AppUser; updateLocalStock?: true } | { updateLocalStock: false };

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

    /**
     * Sprawdza konfigurację magazynu, dostępność produktów, SKU i zakres zwiększanych stanów, po czym wysyła operację do optima-bridge.
     * Każde wywołanie generuje nowy klucz idempotencji; po odpowiedzi osobno zapisuje historię i uruchamia odpytywanie w tle.
     * Zlecenie zewnętrzne i zapis lokalny nie są objęte wspólną transakcją.
     */
    private async queueOperation(input: PWPStockRequest, kind: OptimaBridgePwpKind, options: PwpOptions) {
        if (!env.OPTIMA_BRIDGE_WAREHOUSE_CODE) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje konfiguracji OPTIMA_BRIDGE_WAREHOUSE_CODE.');
        }
        const departmentSlugs = options.updateLocalStock === false ? undefined : getAccessibleDepartmentSlugs(options.user);
        const products = await pwpRepository.findProducts(
            input.products.map(({ productId }) => productId),
            departmentSlugs,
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
            return { sku: product.skuCode, quantity };
        });

        const queued = await optimaBridgeClient.queuePwp(kind, {
            warehouseCode: env.OPTIMA_BRIDGE_WAREHOUSE_CODE,
            items,
        }, `monday-pwp-${kind}-${randomUUID()}`);
        await pwpRepository.createPwp(
            queued.operationId,
            kind,
            [...new Set(products.map((product) => product.department.slug))],
            input.products.map(({ productId, quantity }) => {
                const product = productsById.get(productId)!;
                return { productId, skuCode: product.skuCode, model: product.model, quantity };
            }),
        );
        this.pollOperation(queued.operationId, input.products, kind, departmentSlugs);
        return queued;
    }

    /**
     * Co minutę odczytuje i zapisuje status operacji, ponawiając odczyt także po błędzie integracji lub zapisu statusu.
     * Completed uruchamia aktualizację lokalnych stanów; jej błąd tylko loguje, bez ponowienia aktualizacji.
     * Failed i NeedsReconciliation kończą odpytywanie bez zmiany stanów. Timer działa w pamięci procesu i nie podtrzymuje jego pracy.
     */
    private pollOperation(
        operationId: string,
        products: PWPStockRequest['products'],
        kind: OptimaBridgePwpKind,
        departmentSlugs: string[] | undefined,
    ): void {
        const timer = setTimeout(async () => {
            let result;
            try {
                result = await optimaBridgeClient.getOperation(operationId);
                await pwpRepository.updateStatus(operationId, result.state);
            } catch (error) {
                errorLogger.error({
                    message: 'Nie udało się odczytać lub zapisać statusu PWP; ponowienie za minutę.',
                    operationId,
                    cause: error instanceof Error ? error.message : String(error),
                });
                this.pollOperation(operationId, products, kind, departmentSlugs);
                return;
            }

            if (result.state === OptimaBridgePwpState.Completed) {
                if (!departmentSlugs) return;
                try {
                    await pwpRepository.updateStock(products, kind, departmentSlugs);
                } catch (error) {
                    errorLogger.error({
                        message: 'PWP zakończone w optima-bridge, ale zapis lokalnego stanu nie powiódł się.',
                        operationId,
                        cause: error instanceof Error ? error.message : String(error),
                    });
                }
                return;
            }
            if (result.state === OptimaBridgePwpState.Failed || result.state === OptimaBridgePwpState.NeedsReconciliation) {
                errorLogger.error({
                    message: `optima-bridge PWP: ${result.state}. Zatrzymano odpytywanie; lokalny stan bez zmian.`,
                    operationId,
                    result,
                });
                return;
            }
            this.pollOperation(operationId, products, kind, departmentSlugs);
        }, 60_000);
        timer.unref();
    }
}
