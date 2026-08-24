export type InpostShipmentRequest = Record<string, unknown>;

export type InpostShipmentResponse = {
    id?: string | number;
    status?: string;
    tracking_number?: string;
    [key: string]: unknown;
};

export type InpostLabelOptions = {
    format?: 'pdf' | 'zpl' | 'epl';
};
