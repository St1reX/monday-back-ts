import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../../../../config/env.js';
import { AppError, ErrorNames } from '../../../../errors/errors.js';
import { inpostLabelFormats } from './inpost.const.js';
import type {
    InpostLabelOptions,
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

    async createShipment(shipment: InpostShipmentRequest): Promise<InpostShipmentResponse> {
        this.ensureConfig();

        const response = await fetch(`${this.apiUrl}/organizations/${encodeURIComponent(this.organizationId!)}/shipments`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(shipment),
        });
        const payload = await response.json() as InpostShipmentResponse;

        if (!response.ok) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'InPost nie utworzył przesyłki.');
        }

        return payload;
    }

    async getLabel(shipmentId: string | number, options: InpostLabelOptions = {}): Promise<string> {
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
            if (!this.isLabelTemporarilyUnavailable(lastPayload) || attempt === this.labelRetryAttempts) {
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
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje INPOST_ORGANIZATION_ID.');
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
