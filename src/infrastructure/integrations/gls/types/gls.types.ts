export type GlsLoginResponse = {
    return?: {
        session?: string;
    };
};

export type GlsTrackingResponse = {
    tuStatus?: Array<{
        tuNo?: string;
        progressBar?: { evtNos?: string[] };
    }>;
};

export type GlsShipmentInput = {
    receiver: {
        name: string;
        country: string | null;
        postalCode: string | null;
        city: string | null;
        street: string | null;
        buildingNumber: string | null;
        phone: string | null;
        email: string | null;
    };
    reference: string;
    weightKg: number;
};

export type GlsShipmentResult = {
    shipmentId: string;
    trackingNumber: string;
    labelBase64: string;
};

export type GlsPreparingBoxResponse = {
    return?: {
        id?: string | number;
    };
};

export type GlsLabel = {
    number?: string;
    file?: string;
};

export type GlsLabelResponse = {
    return?: {
        items?: GlsLabel | GlsLabel[];
    };
};

export type GlsSenderAddressResponse = {
    return?: unknown[];
};

export type GlsSoapClient = {
    adeLoginAsync(input: {
        user_name: string;
        user_password: string;
    }): Promise<[GlsLoginResponse]>;
    adePreparingBox_InsertAsync(input: Record<string, unknown>): Promise<[GlsPreparingBoxResponse]>;
    adePreparingBox_GetConsignLabelsExtAsync(input: {
        session: string;
        id: string | number;
        mode: string;
    }): Promise<[GlsLabelResponse]>;
    adeSendAddr_GetDictionaryAsync(input: {
        session: string;
    }): Promise<[GlsSenderAddressResponse]>;
    adeLogoutAsync(input: {
        session: string;
    }): Promise<unknown>;
};
