import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

export type OrderItemProductResponse = {
    id: number;
    skuCode: string;
    model: string;
    manualDimensions: string | null;
    thumbnailPath: string | null;
    imagePath: string | null;
    weightKg: number | null;
    assignedToId: number | null;
    assignedTo: {
        id: number;
        username: string;
        avatar: string | null;
    } | null;
};

export type OrderItemLaserResponse = {
    id: number;
    name: string;
};

export type OrderItemResponse = {
    id: number;
    orderId: number;
    productId: number;
    product: OrderItemProductResponse;
    assignedToId: number | null;
    assignedTo: {
        id: number;
        username: string;
        avatar: string | null;
    } | null;
    palletId: number | null;
    laserId: number | null;
    laser: OrderItemLaserResponse | null;
    sourceWarehouseOrderItemId: number | null;
    status: StatusResponse | null;
    laserStatus: StatusResponse;
    quantity: number;
    notes: string | null;
    sortOrder: number | null;
    cutAt: string | null;
    finishedAt: string | null;
    finishedBy: {
        id: number;
        username: string;
    } | null;
    createdAt: string;
    updatedAt: string;
};

export type OrderItemsByOrderResponse = Record<number, OrderItemResponse[]>;

export type AssignOrderItemsMachineResponse = {
    assignedCount: number;
};
