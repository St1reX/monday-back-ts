import { env } from '../../../config/env.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    createIntegrationExceptionError,
    createIntegrationResponseError,
    integrationProviders,
    readIntegrationJsonResponse,
} from '../../../errors/integrations.error.js';

export class OptimaBridgeClient {
    async updateStock(
        operation: 'add' | 'set',
        items: { sku: string; quantity: number }[],
        idempotencyKey: string,
    ): Promise<void> {
        if (!env.OPTIMA_BRIDGE_API_URL || !env.OPTIMA_BRIDGE_API_TOKEN || !env.OPTIMA_BRIDGE_WAREHOUSE_CODE) {
            throw new AppError(
                ErrorNames.INTERNAL_SERVER_ERROR,
                503,
                'Brakuje konfiguracji OPTIMA_BRIDGE_API_URL, OPTIMA_BRIDGE_API_TOKEN lub OPTIMA_BRIDGE_WAREHOUSE_CODE.',
            );
        }

        try {
            const response = await fetch(`${env.OPTIMA_BRIDGE_API_URL.replace(/\/$/, '')}/api/documents/pwp/${operation}`, {
                method: 'POST',
                redirect: 'manual',
                headers: {
                    Authorization: `Bearer ${env.OPTIMA_BRIDGE_API_TOKEN}`,
                    'Content-Type': 'application/json',
                    'Idempotency-Key': idempotencyKey,
                },
                body: JSON.stringify({ warehouseCode: env.OPTIMA_BRIDGE_WAREHOUSE_CODE, items }),
                signal: AbortSignal.timeout(30_000),
            });
            const payload = await readIntegrationJsonResponse(response);

            if (response.status !== 200) {
                throw createIntegrationResponseError({
                    provider: integrationProviders.optimaBridge,
                    providerStatus: response.status,
                    payload,
                    fallbackMessage: 'optima-bridge odrzucił operację PWP.',
                });
            }
        } catch (error) {
            throw createIntegrationExceptionError({
                provider: integrationProviders.optimaBridge,
                error,
                fallbackMessage: 'Nie udało się potwierdzić operacji PWP w optima-bridge. Przed ponowieniem sprawdź jej wynik.',
            });
        }
    }
}
