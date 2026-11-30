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
    laserId: number | null;
    laser: { id: number; name: string; productionSiteId: number | null } | null;
    scheduleDays: number[];
    scheduleTimes: string[];
    lastScheduledAt: string | null;
    lastScheduledTransportCount: number;
    name: string;
    active: boolean;
    priority: number;
    departmentId: number | null;
    contractorId: number | null;
    pickupWarehouseId: number | null;
    pickupProductionSiteId: number | null;
    deliveryWarehouseId: number | null;
    deliveryProductionSiteId: number | null;
    maxPallets: number | null;
    maxWeightKg: number | null;
    department: { id: number; slug: string; name: string } | null;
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
