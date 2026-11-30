import { env } from '../../../config/env.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    createIntegrationExceptionError,
    createIntegrationResponseError,
    integrationProviders,
    readIntegrationJsonResponse,
} from '../../../errors/integrations.error.js';
import { optimaBridgeOperationSchema, optimaBridgeQueuedSchema } from './schemas/optima-bridge.schema.js';
import type { OptimaBridgePwpRequest } from './types/optima-bridge.request.types.js';
import type { OptimaBridgeOperationResponse, OptimaBridgeQueuedResponse } from './types/optima-bridge.response.types.js';

export class OptimaBridgeClient {
    async queuePwp(
        operation: 'add' | 'set',
        input: OptimaBridgePwpRequest,
        idempotencyKey: string,
    ): Promise<OptimaBridgeQueuedResponse> {
        const payload = await this.request(`/api/documents/pwp/${operation}`, 202, {
            method: 'POST',
            headers: { 'Idempotency-Key': idempotencyKey },
            body: JSON.stringify(input),
        });
        const result = optimaBridgeQueuedSchema.safeParse(payload);
        if (!result.success) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'optima-bridge zwrócił nieprawidłowe potwierdzenie zakolejkowania PWP.');
        }
        return result.data;
    }

    async getOperation(operationId: string): Promise<OptimaBridgeOperationResponse> {
        const payload = await this.request(`/api/operations/${encodeURIComponent(operationId)}`, 200, { method: 'GET' });
        const result = optimaBridgeOperationSchema.safeParse(payload);
        if (!result.success) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'optima-bridge zwrócił nieprawidłowy status operacji PWP.');
        }
        return result.data;
    }

    private async request(path: string, expectedStatus: number, options: RequestInit): Promise<unknown> {
        if (!env.OPTIMA_BRIDGE_API_URL || !env.OPTIMA_BRIDGE_API_TOKEN) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje konfiguracji OPTIMA_BRIDGE_API_URL lub OPTIMA_BRIDGE_API_TOKEN.');
        }
        try {
            const response = await fetch(`${env.OPTIMA_BRIDGE_API_URL.replace(/\/$/, '')}${path}`, {
                ...options,
                redirect: 'manual',
                headers: {
                    Authorization: `Bearer ${env.OPTIMA_BRIDGE_API_TOKEN}`,
                    'Content-Type': 'application/json',
                    ...options.headers,
                },
                signal: AbortSignal.timeout(30_000),
            });
            const payload = await readIntegrationJsonResponse(response);
            if (response.status !== expectedStatus) {
                throw createIntegrationResponseError({
                    provider: integrationProviders.optimaBridge,
                    providerStatus: response.status,
                    payload,
                    fallbackMessage: 'optima-bridge zwrócił nieoczekiwany status HTTP.',
                });
            }
            return payload;
        } catch (error) {
            throw createIntegrationExceptionError({
                provider: integrationProviders.optimaBridge,
                error,
                fallbackMessage: 'Nie udało się potwierdzić wyniku żądania do optima-bridge.',
            });
        }
    }
}
