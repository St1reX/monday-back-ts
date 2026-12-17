import type { OptimaBridgePwpKind } from '@prisma/client';
import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';

import { env } from '../../../config/env.js';
import { appLogger } from '../../../config/logger/appLogger.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    createIntegrationExceptionError,
    createIntegrationResponseError,
    integrationProviders,
} from '../../../errors/integrations.error.js';
import {
    optimaBridgeOperationSchema,
    optimaBridgeQueuedSchema,
} from './schemas/optima-bridge.schema.js';
import type { OptimaBridgePwpRequest } from './types/optima-bridge.request.types.js';
import type {
    OptimaBridgeOperationResponse,
    OptimaBridgeQueuedResponse,
} from './types/optima-bridge.response.types.js';

const bridgeCertificate = readFileSync(new URL('../../../../certs/optima-bridge.pem', import.meta.url));

export class OptimaBridgeClient {
    async queuePwp(
        operation: OptimaBridgePwpKind,
        input: OptimaBridgePwpRequest,
        idempotencyKey: string,
    ): Promise<OptimaBridgeQueuedResponse> {
        const options = {
            method: 'POST' as const,
            headers: { 'Idempotency-Key': idempotencyKey },
            body: JSON.stringify(input),
        };
        while (true) {
            try {
                const payload = await this.request(`/api/documents/pwp/${operation}`, 202, options);
                const result = optimaBridgeQueuedSchema.safeParse(payload);
                if (!result.success) {
                    throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'optima-bridge zwrócił nieprawidłowe potwierdzenie zakolejkowania PWP.');
                }
                return result.data;
            } catch (error) {
                const providerStatus = error instanceof AppError ? error.details?.providerStatus : undefined;
                if (typeof providerStatus !== 'number' || providerStatus < 400 || providerStatus >= 500) {
                    throw error;
                }
                appLogger.warn({
                    message: 'optima-bridge odrzucił PWP. Ponowienie za minutę.',
                    operation,
                    idempotencyKey,
                    providerStatus,
                });
                await sleep(60_000, undefined, { ref: false });
            }
        }
    }

    async getOperation(operationId: string): Promise<OptimaBridgeOperationResponse> {
        const payload = await this.request(`/api/operations/${encodeURIComponent(operationId)}`, 200, { method: 'GET' });
        const result = optimaBridgeOperationSchema.safeParse(payload);
        if (!result.success) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'optima-bridge zwrócił nieprawidłowy status operacji PWP.');
        }
        return result.data;
    }

    private async request(
        path: string,
        expectedStatus: number,
        options: { method: 'GET' | 'POST'; headers?: Record<string, string>; body?: string },
    ): Promise<unknown> {
        if (!env.OPTIMA_BRIDGE_API_URL || !env.OPTIMA_BRIDGE_API_TOKEN) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje konfiguracji OPTIMA_BRIDGE_API_URL lub OPTIMA_BRIDGE_API_TOKEN.');
        }
        try {
            const response = await new Promise<IncomingMessage>((resolve, reject) => {
                const request = httpsRequest(`${env.OPTIMA_BRIDGE_API_URL!.replace(/\/$/, '')}${path}`, {
                    method: options.method,
                    headers: {
                        Authorization: `Bearer ${env.OPTIMA_BRIDGE_API_TOKEN}`,
                        'Content-Type': 'application/json',
                        ...options.headers,
                    },
                    ca: bridgeCertificate,
                    signal: AbortSignal.timeout(30_000),
                }, resolve);
                request.on('error', reject);
                request.end(options.body);
            });
            response.setEncoding('utf8');
            let responseBody = '';
            for await (const chunk of response) responseBody += chunk;
            let payload: unknown = null;
            try {
                payload = JSON.parse(responseBody);
            } catch {
                // Invalid JSON is handled by the HTTP error or response schema below.
            }
            if (response.statusCode !== expectedStatus) {
                throw createIntegrationResponseError({
                    provider: integrationProviders.optimaBridge,
                    providerStatus: response.statusCode,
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
