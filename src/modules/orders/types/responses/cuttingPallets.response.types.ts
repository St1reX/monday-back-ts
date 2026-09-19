import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

export type CuttingPalletItemResponse = {
    id: number;
    orderItemId: number | null;
    sortOrder: number | null;
    orderItem: {
        id: number;
        quantity: number;
        sortOrder: number | null;
        status: StatusResponse | null;
        product: {
            id: number;
            skuCode: string;
            model: string;
        };
    } | null;
};

export type CuttingPalletResponse = {
    id: number;
    orderId: number | null;
    departmentId: number;
    name: string;
    person: string | null;
    sortOrder: number | null;
    createdAt: string;
    updatedAt: string;
    items: CuttingPalletItemResponse[];
};

export type CuttingPalletItemUpdateResponse = {
    id: number;
    updatedAt: string;
    status: StatusResponse | null;
};
