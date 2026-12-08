import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';
import type { OrderContractorCourier } from '@prisma/client';
import type { WarehouseOrderType } from '../../../warehouse/constants/warehouse.const.js';

export type OrderDepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
};

export type OrderContractorResponse = {
    id: number;
    name: string;
    photo: string | null;
    email: string | null;
    phone: string | null;
    street: string | null;
    buildingNumber: string | null;
    city: string | null;
    postalCode: string | null;
    country: string;
    preferredCourier: OrderContractorCourier;
    preferredCourierLabel: string;
};

export type OrderResponse = {
    id: number;
    departmentId: number;
    department: OrderDepartmentResponse;
    contractorId: number | null;
    contractor: OrderContractorResponse | null;
    sourceWarehouseOrderId: number | null;
    sourceWarehouseOrderType: WarehouseOrderType | null;
    sourceWarehouseOrderNoContainers: boolean;
    status: StatusResponse | null;
    type: string;
    name: string | null;
    company: string | null;
    isArchived: boolean;
    dateFrom: string | null;
    dateTo: string | null;
    notes: string | null;
    itemsCount: number;
    createdAt: string;
    updatedAt: string;
};

export type DeleteOrderResponse = {
    message: string;
};

export type ReadyForWarehouseErrorDetails = {
    type: 'READY_FOR_WAREHOUSE_VALIDATION';
    hasItems: boolean;
    notReadyItems: number;
    unassignedItems: number;
    notReadyPallets: number;
};
