import type { PalletType } from '@prisma/client';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';

export type OrderPalletResponse = {
    id: number;
    warehouseOrderId: number | null;
    ownerDepartmentId: number | null;
    name: string;
    type: PalletType | null;
    weight: number | null;
    extraWeight: number | null;
    manualWeightKg: number | null;
    ready: boolean;
    status: StatusResponse;
    readyForTransportAt: string | null;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    finishedAt: string | null;
    sortOrder: number | null;
    ownerUser: {
        id: number;
        username: string;
    } | null;
    pickedUpBy: {
        id: number;
        username: string;
    } | null;
    deliveredBy: {
        id: number;
        username: string;
    } | null;
};

export type DeleteOrderPalletResponse = {
    message: string;
};
