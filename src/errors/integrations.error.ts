import { AppError, ErrorNames, isAppError } from './errors.js';

export const integrationProviders = {
    baseLinker: 'baselinker',
    geoapify: 'geoapify',
    gls: 'gls',
    inpost: 'inpost',
    optimaBridge: 'optima-bridge',
} as const;

export type IntegrationProvider = typeof integrationProviders[keyof typeof integrationProviders];

type IntegrationErrorInput = {
    provider: IntegrationProvider;
    providerStatus?: number;
    payload?: unknown;
    fallbackMessage: string;
};

type IntegrationExceptionInput = IntegrationErrorInput & {
    error: unknown;
};

type ParsedIntegrationError = {
    message: string;
    providerCode?: string;
    isValidationError?: boolean;
    validationIssues?: string[];
};

/**
 * Zamienia odpowiedź błędną dostawcy zewnętrznego na jednolity AppError.
 * Do details trafiają wyłącznie dane przydatne do diagnostyki, bez całego payloadu API.
 */
export function createIntegrationResponseError(input: IntegrationErrorInput): AppError {
    const parsedError = parseIntegrationError(input.provider, input.payload, input.fallbackMessage);
    const isClientError = parsedError.isValidationError || (input.providerStatus !== undefined
        && input.providerStatus >= 400
        && input.providerStatus < 500);

    return new AppError(
        isClientError ? ErrorNames.VALIDATION_ERROR : ErrorNames.INTERNAL_SERVER_ERROR,
        isClientError ? 422 : 502,
        parsedError.message,
        true,
        {
            provider: input.provider,
            ...(input.providerStatus !== undefined ? { providerStatus: input.providerStatus } : {}),
            ...(parsedError.providerCode ? { providerCode: parsedError.providerCode } : {}),
            ...(parsedError.validationIssues?.length
                ? { validationIssues: parsedError.validationIssues }
                : {}),
        },
    );
}

/**
 * Normalizuje wyjątki klienta integracji, np. fault SOAP z GLS.
 * Nasze AppError pozostają bez zmian, aby nie zatracić błędów walidacji lokalnej.
 */
export function createIntegrationExceptionError(input: IntegrationExceptionInput): AppError {
    if (isAppError(input.error)) return input.error;

    return createIntegrationResponseError({
        provider: input.provider,
        providerStatus: input.providerStatus,
        payload: input.payload ?? input.error,
        fallbackMessage: input.fallbackMessage,
    });
}

export async function readIntegrationJsonResponse(response: Response): Promise<unknown> {
    try {
        return await response.json();
    } catch {
        return null;
    }
}

function parseIntegrationError(
    provider: IntegrationProvider,
    payload: unknown,
    fallbackMessage: string,
): ParsedIntegrationError {
    switch (provider) {
        case integrationProviders.inpost:
            return parseInpostError(payload, fallbackMessage);
        case integrationProviders.baseLinker:
            return parseBaseLinkerError(payload, fallbackMessage);
        case integrationProviders.geoapify:
            return parseGeoapifyError(payload, fallbackMessage);
        case integrationProviders.gls:
            return parseGlsError(payload, fallbackMessage);
        case integrationProviders.optimaBridge: {
            const response = toRecord(payload);
            const message = getString(response?.detail) || getString(response?.message) || getString(response?.title);
            return { message: message ? `optima-bridge: ${message}` : fallbackMessage };
        }
    }
}

function parseInpostError(payload: unknown, fallbackMessage: string): ParsedIntegrationError {
    const response = toRecord(payload);
    const validationIssues = collectValidationIssues(response?.details).slice(0, 10);
    const message = validationIssues.length
        ? `InPost odrzucił dane: ${validationIssues.join('; ')}`
        : getString(response?.message)
            ? `InPost: ${getString(response?.message)}`
            : fallbackMessage;

    return {
        message,
        providerCode: getString(response?.error) || undefined,
        validationIssues,
    };
}

function parseBaseLinkerError(payload: unknown, fallbackMessage: string): ParsedIntegrationError {
    const response = toRecord(payload);
    const message = getString(response?.error_message);

    return {
        message: message ? `BaseLinker: ${message}` : fallbackMessage,
        providerCode: getString(response?.error_code) || undefined,
    };
}

function parseGeoapifyError(payload: unknown, fallbackMessage: string): ParsedIntegrationError {
    const response = toRecord(payload);
    const message = getString(response?.message);

    return {
        message: message ? `Geoapify: ${message}` : fallbackMessage,
        providerCode: getString(response?.code) || undefined,
    };
}

function parseGlsError(payload: unknown, fallbackMessage: string): ParsedIntegrationError {
    const response = toRecord(payload);
    const root = toRecord(response?.root) ?? response;
    const envelope = toRecord(root?.Envelope);
    const body = toRecord(envelope?.Body);
    const fault = toRecord(body?.Fault ?? root?.Fault) ?? root;
    const faultCode = getSoapText(fault?.faultcode ?? toRecord(fault?.Code)?.Value);
    const faultMessage = getSoapText(fault?.faultstring ?? fault?.faultString ?? toRecord(fault?.Reason)?.Text);
    const message = faultMessage || findGlsFaultMessage(payload);

    return {
        message: message ? `GLS: ${message}` : fallbackMessage,
        providerCode: faultCode || undefined,
        isValidationError: /(?:^|:)(?:Client|Sender)(?:\.|$)/i.test(faultCode ?? '')
            || /rzipcode|\bzip\b|zip[\s_-]*code|post(?:al)?[\s_-]*code|kod[\s_-]+pocztow/i.test(faultMessage ?? ''),
    };
}

function getSoapText(value: unknown): string | null {
    return getString(value) || getString(toRecord(value)?.$value);
}

function findGlsFaultMessage(value: unknown): string | null {
    if (value instanceof Error) return value.message || null;

    const record = toRecord(value);
    if (!record) return null;

    for (const key of ['faultstring', 'faultString', 'message', 'Message']) {
        const message = getString(record[key]);
        if (message) return message;
    }

    for (const value of Object.values(record)) {
        const message = findGlsFaultMessage(value);
        if (message) return message;
    }

    return null;
}

function collectValidationIssues(value: unknown, path = ''): string[] {
    if (typeof value === 'string') {
        return [`${path || 'dane przesyłki'}: ${value}`];
    }

    if (Array.isArray(value)) {
        return value.flatMap((item, index) => collectValidationIssues(item, `${path}[${index}]`));
    }

    const record = toRecord(value);
    if (!record) return [];

    return Object.entries(record).flatMap(([key, item]) =>
        collectValidationIssues(item, path ? `${path}.${key}` : key),
    );
}

function toRecord(value: unknown): Record<string, unknown> | null {
    return typeof value === 'object' && value !== null ? value as Record<string, unknown> : null;
}

function getString(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}
