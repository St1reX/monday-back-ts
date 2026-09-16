export type GlsLoginResponse = {
    return?: {
        session?: string;
    };
};

export type GlsPreparingBoxResponse = {
    return?: {
        id?: string | number;
    };
};

export type GlsLabelResponse = {
    return?: {
        labels?: string;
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
    adePreparingBox_GetConsignLabelsAsync(input: {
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
