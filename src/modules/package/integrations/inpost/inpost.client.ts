import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../../../../config/env.js';
import { AppError, ErrorNames } from '../../../../errors/errors.js';
import { inpostLabelFormats } from './inpost.const.js';
import type {
    InpostLabelOptions,
    InpostShipmentInput,
    InpostShipmentResult,
    InpostShipmentRequest,
    InpostShipmentResponse,
} from './types/inpost.types.js';

export class InpostClient {
    readonly apiUrl = env.INPOST_API_URL;
    readonly token = env.INPOST_TOKEN;
    readonly organizationId = env.INPOST_ORGANIZATION_ID;
    readonly service = env.INPOST_SERVICE;
    readonly labelRetryAttempts = env.INPOST_LABEL_RETRY_ATTEMPTS;
    readonly labelRetryDelayMs = env.INPOST_LABEL_RETRY_DELAY_MS;

    async createShipment(input: InpostShipmentInput): Promise<InpostShipmentResult> {
        const shipment = await this.createShipmentRequest(input);
        const shipmentResponse = await this.createShipmentInApi(shipment);

        if (!shipmentResponse.id) {
            throw new AppError(
                ErrorNames.INTERNAL_SERVER_ERROR,
                502,
                'InPost nie zwrócił ID przesyłki.',
            );
        }

        return {
            shipmentId: String(shipmentResponse.id),
            trackingNumber: shipmentResponse.tracking_number
                ? String(shipmentResponse.tracking_number)
                : null,
            labelBase64: await this.getLabel(shipmentResponse.id, { format: 'pdf' }),
        };
    }

    private createShipmentRequest(input: InpostShipmentInput): InpostShipmentRequest {
        const { contractor, package: shipmentPackage } = input;
        const countryCode = contractor.country?.trim();
        const missingAddressFields = [
            ['phone', contractor.phone],
            ['street', contractor.street],
            ['buildingNumber', contractor.buildingNumber],
            ['city', contractor.city],
            ['postalCode', contractor.postalCode],
            ['country', countryCode],
        ].filter(([, value]) => !String(value || '').trim());

        if (!countryCode || missingAddressFields.length > 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Kontrahent nie ma kompletnych danych dla InPost.',
            );
        }

        const dimensions = shipmentPackage.items.reduce(
            (current, item) => ({
                lengthCm: Math.max(current.lengthCm, item.product.lengthCm || 0),
                widthCm: Math.max(current.widthCm, item.product.widthCm || 0),
                heightCm: Math.max(current.heightCm, item.product.heightCm || 0),
            }),
            { lengthCm: 0, widthCm: 0, heightCm: 0 },
        );
        const productsWeightKg = shipmentPackage.items.reduce(
            (sum, item) => sum + (item.product.weightKg || 0) * item.quantity,
            0,
        );
        const weightKg = shipmentPackage.weightKg ?? productsWeightKg;

        if (!weightKg || !dimensions.lengthCm || !dimensions.widthCm || !dimensions.heightCm) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Paczka nie ma kompletnej wagi i wymiarów dla InPost.',
            );
        }

        return {
            receiver: {
                company_name: contractor.name,
                email: contractor.email || undefined,
                phone: contractor.phone,
                address: {
                    street: contractor.street,
                    building_number: contractor.buildingNumber,
                    city: contractor.city,
                    post_code: contractor.postalCode,
                    country_code: countryCode.toUpperCase(),
                },
            },
            parcels: [
                {
                    id: shipmentPackage.name,
                    dimensions: {
                        length: String(Math.ceil(dimensions.lengthCm * 10)),
                        width: String(Math.ceil(dimensions.widthCm * 10)),
                        height: String(Math.ceil(dimensions.heightCm * 10)),
                        unit: 'mm',
                    },
                    weight: {
                        amount: String(Math.min(weightKg, 25)),
                        unit: 'kg',
                    },
                    is_non_standard: false,
                },
            ],
            service: this.service,
            reference: input.references || input.orderNumber,
        };
    }

    private async createShipmentInApi(
        shipment: InpostShipmentRequest,
    ): Promise<InpostShipmentResponse> {
        this.ensureConfig();

        const response = await fetch(
            `${this.apiUrl}/organizations/${encodeURIComponent(this.organizationId!)}/shipments`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(shipment),
            },
        );
        const payload = (await response.json()) as InpostShipmentResponse;

        if (!response.ok) {
            const validationIssues = collectInpostValidationIssues(payload.details).slice(0, 10);
            const providerMessage = validationIssues.length
                ? `InPost odrzucił dane przesyłki: ${validationIssues.join('; ')}`
                : typeof payload.message === 'string'
                    ? `InPost odrzucił dane przesyłki: ${payload.message}`
                    : 'InPost nie utworzył przesyłki.';
            throw new AppError(
                response.status >= 400 && response.status < 500
                    ? ErrorNames.VALIDATION_ERROR
                    : ErrorNames.INTERNAL_SERVER_ERROR,
                response.status >= 400 && response.status < 500 ? 422 : 502,
                providerMessage,
                true,
                {
                    provider: 'inpost',
                    providerStatus: response.status,
                    validationIssues,
                },
            );
        }

        return payload;
    }

    private async getLabel(
        shipmentId: string | number,
        options: InpostLabelOptions = {},
    ): Promise<string> {
        this.ensureConfig();

        const params = new URLSearchParams({ format: options.format || inpostLabelFormats.pdf });
        const url = `${this.apiUrl}/shipments/${encodeURIComponent(shipmentId)}/label?${params.toString()}`;
        let lastPayload: unknown = null;

        for (let attempt = 1; attempt <= this.labelRetryAttempts; attempt += 1) {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${this.token}`,
                },
            });

            if (response.ok) {
                return Buffer.from(await response.arrayBuffer()).toString('base64');
            }

            lastPayload = await response.json();
            if (
                !this.isLabelTemporarilyUnavailable(lastPayload) ||
                attempt === this.labelRetryAttempts
            ) {
                break;
            }

            await sleep(this.labelRetryDelayMs);
        }

        throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'InPost nie zwrócił etykiety.');
    }

    private ensureConfig(): void {
        if (!this.apiUrl) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje INPOST_API_URL.');
        }

        if (!this.token) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje INPOST_TOKEN.');
        }

        if (!this.organizationId) {
            throw new AppError(
                ErrorNames.INTERNAL_SERVER_ERROR,
                503,
                'Brakuje INPOST_ORGANIZATION_ID.',
            );
        }
    }

    private isLabelTemporarilyUnavailable(payload: unknown): boolean {
        if (!payload || typeof payload !== 'object') return false;

        return (
            'error' in payload &&
            'message' in payload &&
            'details' in payload &&
            payload.error === 'invalid_action' &&
            payload.message === 'shipment_status_incorrect' &&
            typeof payload.details === 'object' &&
            payload.details !== null &&
            'action' in payload.details &&
            payload.details.action === 'get_label'
        );
    }
}

function collectInpostValidationIssues(value: unknown, path = ''): string[] {
    if (typeof value === 'string') {
        return [`${path || 'dane przesyłki'}: ${value}`];
    }

    if (Array.isArray(value)) {
        return value.flatMap((item, index) => collectInpostValidationIssues(item, `${path}[${index}]`));
    }

    if (typeof value === 'object' && value !== null) {
        return Object.entries(value).flatMap(([key, item]) =>
            collectInpostValidationIssues(item, path ? `${path}.${key}` : key),
        );
    }

    return [];
}
