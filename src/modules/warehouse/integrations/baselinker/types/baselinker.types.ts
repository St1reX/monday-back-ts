export type BaseLinkerProductDetails = {
    baselinkerProductId: number;
    sku: string | null;
    weightKg: number;
    heightCm: number;
    widthCm: number;
    lengthCm: number;
    raw: unknown;
};

export type BaseLinkerResponse<TPayload> = TPayload & {
    status?: string;
    error_message?: string;
    error_code?: string;
};

export type BaseLinkerProductsListResponse = {
    products?: Record<string, {
        id?: number | string;
        sku?: string | null;
    }>;
};

export type BaseLinkerProductsDataResponse = {
    products?: Record<string, BaseLinkerRawProductDetails>;
};

export type BaseLinkerRawProductDetails = {
    sku?: string | null;
    weight: number | string;
    height: number | string;
    width: number | string;
    length: number | string;
};
