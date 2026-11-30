import type { z } from 'zod';
import type { baseLinkerOrderSchema } from '../schemas/baselinker.schema.js';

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

export type BaseLinkerRawOrder = z.infer<typeof baseLinkerOrderSchema>;

export type BaseLinkerOrderDetails = {
    baselinkerOrderId: number;
    products: { skuCode: string; quantity: number }[];
};
