import type { InpostLabelFormat } from '../inpost.const.js';

export type InpostShipmentRequest = Record<string, unknown>;

export type InpostShipmentInput = {
    orderNumber: string;
    package: {
        name: string;
        weightKg: number | null;
        items: Array<{
            quantity: number;
            product: {
                weightKg: number | null;
                heightCm: number | null;
                lengthCm: number | null;
                widthCm: number | null;
            };
        }>;
    };
    contractor: {
        name: string;
        email: string | null;
        phone: string | null;
        street: string | null;
        buildingNumber: string | null;
        city: string | null;
        postalCode: string | null;
        country: string | null;
    };
    references?: string;
};

export type InpostShipmentResponse = {
    id?: string | number;
    status?: string;
    tracking_number?: string;
    message?: string;
    details?: unknown;
    [key: string]: unknown;
};

export type InpostShipmentResult = {
    shipmentId: string;
    trackingNumber: string | null;
    labelBase64: string;
};

export type InpostLabelOptions = {
    format?: InpostLabelFormat;
};
