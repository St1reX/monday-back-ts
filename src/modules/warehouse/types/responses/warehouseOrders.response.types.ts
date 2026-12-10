import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';
import type { WarehouseOrderType } from '../../constants/warehouse.const.js';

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
    departmentPallets: Array<{
        id: number;
        name: string;
    }>;
    packageId: number | null;
    package: {
        id: number;
        name: string;
    } | null;
    status: StatusResponse;
    errorReason: string | null;
    departmentOrder: {
        id: number;
        name: string | null;
        departmentName: string;
        itemCount: number;
    } | null;
    quantity: number;
    sortOrder: number | null;
    createdAt: string;
    updatedAt: string;
};

export type WarehouseDepartmentProgressResponse = {
    orderId: number;
    orderName: string | null;
    department: {
        id: number;
        slug: string;
        name: string;
        color: string | null;
    };
    status: StatusResponse | null;
    isReadyForWarehouse: boolean;
    itemCount: number;
    totalQuantity: number;
    completedQuantity: number;
};

export type WarehouseLogisticsProgressResponse = {
    total: number;
    ready: number;
};

export type WarehouseOrderMergeResponse = WarehouseOrderResponse & {
    filesError: string | null;
};

export type FinishWarehouseCollectionResponse = WarehouseOrderResponse & {
    pwpError?: string;
};

export type WarehouseOrderResponse = {
    id: number;
    orderNumber: string;
    publicShareToken: string;
    contractorId: number | null;
    company: string | null;
    orderType: WarehouseOrderType;
    isSmallOrder: boolean;
    isInternalOrder: boolean;
    status: StatusResponse;
    distributedAt: string | null;
    packingStartedAt: string | null;
    readyAt: string | null;
    archivedAt: string | null;
    dateTo: string | null;
    noContainers: boolean | null;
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
    allDepartmentOrdersReady: boolean;
    departmentProgress: WarehouseDepartmentProgressResponse[];
    palletProgress: WarehouseLogisticsProgressResponse;
    packageProgress: WarehouseLogisticsProgressResponse;
    items?: WarehouseOrderItemResponse[];
    createdAt: string;
    updatedAt: string;
};
