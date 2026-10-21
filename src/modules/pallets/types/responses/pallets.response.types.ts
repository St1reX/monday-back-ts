import type { PalletType } from '@prisma/client';
import type { PalletItemSourceType } from '../../constants/pallets.const.js';
import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

type PalletUserResponse = {
    id: number;
    username: string;
} | null;

export type PalletOwnerResponse = NonNullable<PalletUserResponse>;

export type PalletItemResponse = {
    id: number;
    sourceType: PalletItemSourceType;
    orderId: number | null;
    warehouseOrderId: number | null;
    sourceWarehouseOrderItemId: number | null;
    department: {
        id: number;
        slug: string;
        name: string;
    } | null;
    productId: number | null;
    skuCode: string | null;
    model: string | null;
    quantity: number;
    weightKg: number | null;
    totalWeightKg: number;
    status: StatusResponse | null;
    sortOrder: number | null;
    createdAt: string;
    updatedAt: string;
};

export type PalletAssignmentResponse = {
    orderId: number;
    assignedAt: string;
    assignedBy: PalletUserResponse;
};

export type PalletResponse = {
    id: number;
    warehouseOrderId: number | null;
    ownerDepartmentId: number | null;
    name: string;
    type: PalletType | null;
    weight: number | null;
    extraWeight: number | null;
    manualWeightKg: number | null;
    ready: boolean;
    locked: boolean;
    status: StatusResponse;
    readyForTransportAt: string | null;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    finishedAt: string | null;
    sortOrder: number | null;
    ownerUser: PalletUserResponse;
    pickedUpBy: PalletUserResponse;
    deliveredBy: PalletUserResponse;
    assignments: PalletAssignmentResponse[];
    items: PalletItemResponse[];
    availableItems: PalletItemResponse[];
    summary: {
        itemCount: number;
        quantity: number;
        productsWeightKg: number;
        manualWeightKg: number | null;
        totalWeightKg: number;
        isManualWeight: boolean;
    };
};

export type DeletePalletResponse = {
    message: string;
};

export type PalletReadyErrorDetails = {
    type: 'PALLET_READY_VALIDATION';
    hasItems: boolean;
    notReadyItems: number;
};
