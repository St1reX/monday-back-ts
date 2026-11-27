import type { DriverTransportType } from '@prisma/client';

type DriverTriggerLocationResponse = {
    id: number;
    slug: string;
    name: string;
};

export type DriverTriggerResponse = {
    id: number;
    type: DriverTransportType;
    isCronTrigger: boolean;
    name: string;
    active: boolean;
    priority: number;
    departmentId: number;
    contractorId: number | null;
    pickupWarehouseId: number | null;
    pickupProductionSiteId: number | null;
    deliveryWarehouseId: number | null;
    deliveryProductionSiteId: number | null;
    maxPallets: number | null;
    maxWeightKg: number | null;
    department: { id: number; slug: string; name: string };
    contractor: { id: number; name: string } | null;
    pickupWarehouse: DriverTriggerLocationResponse | null;
    pickupProductionSite: DriverTriggerLocationResponse | null;
    deliveryWarehouse: DriverTriggerLocationResponse | null;
    deliveryProductionSite: DriverTriggerLocationResponse | null;
    createdAt: string;
    updatedAt: string;
};

export type DeleteDriverTriggerResponse = {
    message: string;
};
