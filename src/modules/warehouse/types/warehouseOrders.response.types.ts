import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';
import type { WarehouseOrderType } from '../constants/warehouse.const.js';

export type WarehouseOrderItemResponse = {
    id: number;
    warehouseOrderId: number;
    productId: number;
    product: {
        id: number;
        skuCode: string;
        model: string;
        warehousePosition: string | null;
        department: {
            id: number;
            slug: string;
            name: string;
        };
    };
    palletId: number | null;
    pallet: {
        id: number;
        name: string;
    } | null;
    packageId: number | null;
    package: {
        id: number;
        name: string;
    } | null;
    status: StatusResponse;
    errorReason: string | null;
    quantity: number;
    sortOrder: number | null;
    createdAt: string;
    updatedAt: string;
};

export type WarehouseOrderResponse = {
    id: number;
    orderNumber: string;
    publicShareToken: string;
    company: string | null;
    orderType: WarehouseOrderType;
    isSmallOrder: boolean;
    status: StatusResponse;
    distributedAt: string | null;
    packingStartedAt: string | null;
    readyAt: string | null;
    archivedAt: string | null;
    dateTo: string | null;
    noPallets: boolean;
    invertedPacking: boolean;
    createdBy: number | null;
    creatorName: string | null;
    counts: {
        itemCount: number;
        totalQuantity: number;
        collectedQuantity: number;
        readyQuantity: number;
        notCollectedQuantity: number;
        palletsCount: number;
        packagesCount: number;
        departmentOrdersCount: number;
    };
    items?: WarehouseOrderItemResponse[];
    createdAt: string;
    updatedAt: string;
};
