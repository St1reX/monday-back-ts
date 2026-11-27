import type { OrderContractorCourier } from '@prisma/client';
import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

export type WarehousePackageItemResponse = {
    id: number;
    warehouseOrderId: number;
    productId: number;
    product: {
        id: number;
        skuCode: string;
        model: string;
        warehousePosition: string | null;
        weightKg: number | null;
        heightCm: number | null;
        lengthCm: number | null;
        widthCm: number | null;
        department: {
            id: number;
            slug: string;
            name: string;
        };
    };
    palletId: number | null;
    packageId: number | null;
    status: StatusResponse;
    errorReason: string | null;
    quantity: number;
    totalWeightKg: number;
    sortOrder: number | null;
    createdAt: string;
    updatedAt: string;
};

export type WarehousePackageResponse = {
    id: number;
    warehouseOrderId: number;
    name: string;
    weightKg: number | null;
    manualWeightKg: number | null;
    labelProvider: OrderContractorCourier | null;
    shipmentId: string | null;
    trackingNumber: string | null;
    pickedUpByCarrierAt: string | null;
    labelPath: string | null;
    labelCreatedAt: string | null;
    errors: string[];
    printJobId: number | null;
    printedAt: string | null;
    sortOrder: number | null;
    status: StatusResponse;
    ready: boolean;
    items: WarehousePackageItemResponse[];
    availableItems: WarehousePackageItemResponse[];
    summary: {
        itemCount: number;
        quantity: number;
        productsWeightKg: number;
        manualWeightKg: number | null;
        totalWeightKg: number;
        isManualWeight: boolean;
    };
    createdAt: string;
    updatedAt: string;
};

export type PrintWarehousePackageLabelResponse = {
    package: WarehousePackageResponse;
    printJobId: number;
};

export type DeleteWarehousePackageResponse = {
    message: string;
};
