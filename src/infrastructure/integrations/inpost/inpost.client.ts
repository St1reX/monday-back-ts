import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../../../config/env.js';
import {
    createIntegrationResponseError,
    integrationProviders,
    readIntegrationJsonResponse,
} from '../../../errors/integrations.error.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { inpostCarrierPickupStatuses, inpostFallbackDimensionsCm, inpostLabelFormats } from './inpost.const.js';
import type {
    InpostLabelOptions,
    InpostShipmentInput,
    InpostShipmentResult,
    InpostShipmentRequest,
    InpostShipmentResponse,
    InpostTrackingResponse,
} from './types/inpost.types.js';

export class InpostClient {
    readonly apiUrl = env.INPOST_API_URL;
    readonly token = env.INPOST_TOKEN;
    readonly organizationId = env.INPOST_ORGANIZATION_ID;
    readonly service = env.INPOST_SERVICE;
    readonly labelRetryAttempts = env.INPOST_LABEL_RETRY_ATTEMPTS;
    readonly labelRetryDelayMs = env.INPOST_LABEL_RETRY_DELAY_MS;

    async hasBeenPickedUpByCarrier(trackingNumber: string): Promise<boolean> {
        if (!this.apiUrl) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje INPOST_API_URL.');
        }

        const response = await fetch(
            `${this.apiUrl}/tracking/${encodeURIComponent(trackingNumber)}`,
            { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) },
        );
        if (response.status === 404) return false;
        const payload = await readIntegrationJsonResponse(response) as InpostTrackingResponse | null;
        if (!response.ok) {
            throw createIntegrationResponseError({
                provider: integrationProviders.inpost,
                providerStatus: response.status,
                payload,
                fallbackMessage: 'InPost nie zwrócił trackingu przesyłki.',
            });
        }
        if (payload?.tracking_number !== trackingNumber) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'InPost zwrócił tracking innej przesyłki lub niepełną odpowiedź.');
        }

        const statuses = [payload.status, ...(payload.tracking_details ?? []).map((event) => event.status)];
        return statuses.some((status) => typeof status === 'string' && inpostCarrierPickupStatuses.includes(status));
    }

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

        const labelBase64 = await this.getLabel(shipmentResponse.id, { format: 'pdf' });
        const trackingNumber = shipmentResponse.tracking_number?.trim()
            || await this.getTrackingNumber(shipmentResponse.id);

        return {
            shipmentId: String(shipmentResponse.id),
            trackingNumber,
            labelBase64,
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

        const hasCompleteDimensions = shipmentPackage.items.length > 0 && shipmentPackage.items.every(
            ({ product }) => [product.lengthCm, product.widthCm, product.heightCm].every(
                (dimension) => dimension !== null && Number.isFinite(dimension) && dimension > 0,
            ),
        );
        const dimensions = hasCompleteDimensions ? shipmentPackage.items.reduce(
            (current, item) => ({
                lengthCm: Math.max(current.lengthCm, item.product.lengthCm || 0),
                widthCm: Math.max(current.widthCm, item.product.widthCm || 0),
                heightCm: Math.max(current.heightCm, item.product.heightCm || 0),
            }),
            { lengthCm: 0, widthCm: 0, heightCm: 0 },
        ) : inpostFallbackDimensionsCm;
        const productsWeightKg = shipmentPackage.items.reduce(
            (sum, item) => sum + (item.product.weightKg || 0) * item.quantity,
            0,
        );
        const weightKg = shipmentPackage.weightKg ?? productsWeightKg;

        if (!Number.isFinite(weightKg) || weightKg <= 0) {
            throw new AppError(
                ErrorNames.CONFLICT,
                409,
                'Paczka nie ma poprawnej wagi dla InPost.',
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
                    is_non_standard: Math.max(dimensions.lengthCm, dimensions.widthCm, dimensions.heightCm) > 120
                        || dimensions.lengthCm + dimensions.widthCm + dimensions.heightCm > 220,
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
        const payload = await readIntegrationJsonResponse(response) as InpostShipmentResponse;

        if (!response.ok) {
            throw createIntegrationResponseError({
                provider: integrationProviders.inpost,
                providerStatus: response.status,
                payload,
                fallbackMessage: 'InPost nie utworzył przesyłki.',
            });
        }

        return payload;
    }

    private async getTrackingNumber(shipmentId: string | number): Promise<string> {
        const response = await fetch(
            `${this.apiUrl}/shipments/${encodeURIComponent(shipmentId)}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${this.token}`,
                },
            },
        );
        const payload = await readIntegrationJsonResponse(response) as InpostShipmentResponse | null;

        if (!response.ok) {
            throw createIntegrationResponseError({
                provider: integrationProviders.inpost,
                providerStatus: response.status,
                payload,
                fallbackMessage: 'InPost nie zwrócił danych przesyłki.',
            });
        }

        const trackingNumber = payload?.tracking_number?.trim();

        if (!trackingNumber) {
            throw new AppError(
                ErrorNames.INTERNAL_SERVER_ERROR,
                502,
                'InPost nie zwrócił numeru śledzenia przesyłki po pobraniu etykiety.',
            );
        }

        return trackingNumber;
    }

    private async getLabel(
        shipmentId: string | number,
        options: InpostLabelOptions = {},
    ): Promise<string> {
        this.ensureConfig();

        const params = new URLSearchParams({ format: options.format || inpostLabelFormats.pdf });
        const url = `${this.apiUrl}/shipments/${encodeURIComponent(shipmentId)}/label?${params.toString()}`;
        let lastPayload: unknown = null;
        let lastResponseStatus: number | undefined;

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

            lastResponseStatus = response.status;
            lastPayload = await readIntegrationJsonResponse(response);
            if (
                !this.isLabelTemporarilyUnavailable(lastPayload) ||
                attempt === this.labelRetryAttempts
            ) {
                break;
            }

            await sleep(this.labelRetryDelayMs);
        }

        throw createIntegrationResponseError({
            provider: integrationProviders.inpost,
            providerStatus: lastResponseStatus,
            payload: lastPayload,
            fallbackMessage: 'InPost nie zwrócił etykiety.',
        });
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
