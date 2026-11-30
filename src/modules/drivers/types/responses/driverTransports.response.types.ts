import type { DriverTransportSource, DriverTransportType, PalletType } from '@prisma/client';
import type { LocationResponse } from '../../../locations/types/responses/locations.response.types.js';
import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

export type DriverTransportUserResponse = { id: number; username: string };

export type DriverTransportLocationResponse = {
    id: number;
    name: string;
    kind: 'warehouse' | 'production-site';
};

export type ActiveDriverTransportResponse = {
    id: number;
    creator: DriverTransportUserResponse | null;
    source: DriverTransportSource;
    type: DriverTransportType;
    pickup: DriverTransportLocationResponse | null;
    delivery: DriverTransportLocationResponse | null;
    notes: string | null;
    palletCount: number;
    orderItemCount: number;
    shortageCount: number;
    status: { code: string; label: string; color: string | null };
    createdAt: string;
};

export type DriverTransportResponse = {
    id: number;
    source: DriverTransportSource;
    type: DriverTransportType;
    departmentId: number | null;
    department: { id: number; slug: string; name: string } | null;
    triggerId: number | null;
    status: StatusResponse;
    createdById: number | null;
    creator: DriverTransportUserResponse | null;
    driverId: number | null;
    driver: DriverTransportUserResponse | null;
    pickupWarehouseId: number | null;
    pickupProductionSiteId: number | null;
    deliveryWarehouseId: number | null;
    deliveryProductionSiteId: number | null;
    pickupWarehouse: LocationResponse | null;
    pickupProductionSite: LocationResponse | null;
    deliveryWarehouse: LocationResponse | null;
    deliveryProductionSite: LocationResponse | null;
    notes: string | null;
    weightKg: number | null;
    pallets: Array<{ id: number; name: string; type: PalletType | null; weightKg: number | null; status: StatusResponse; releasedAt: string | null }>;
    orderItems: Array<{ id: number; orderId: number; skuCode: string; name: string; quantity: number; releasedAt: string | null }>;
    shortages: Array<{ id: number; departmentId: number; skuCode: string | null; name: string | null; quantity: number; stage: DriverTransportType; releasedAt: string | null }>;
    acceptedAt: string | null;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    createdAt: string;
    updatedAt: string;
};
