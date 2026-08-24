export const orderStatusScope = 'department_order';
export const orderItemStatusScope = 'department_item';
export const laserStatusScope = 'laser';
export const palletStatusScope = 'pallet';
export const warehouseItemStatusScope = 'warehouse_item';

export const orderStatusCodes = {
    active: 'ACTIVE',
    sentToWarehouse: 'SENT_TO_WAREHOUSE',
    archived: 'ARCHIVED',
} as const;

export type OrderStatusCode = (typeof orderStatusCodes)[keyof typeof orderStatusCodes];

export const orderItemStatusCodes = {
    cut: 'CUT',
    done: 'DONE',
    packed: 'PACKED',
} as const;

export const laserStatusCodes = {
    cut: 'LASER_CUT',
} as const;

const readyItemStatusByDepartment: Record<string, string> = {
    blotniki: orderItemStatusCodes.packed,
    opaski: orderItemStatusCodes.packed,
    progi: orderItemStatusCodes.done,
    ss: orderItemStatusCodes.packed,
};

export function getReadyItemStatusCode(departmentSlug: string): string {
    return readyItemStatusByDepartment[departmentSlug]!;
}

export const palletStatusCodes = {
    inProgress: 'in_progress',
    waitingForDriverPickup: 'waiting_for_driver_pickup',
    pickedUpByDriver: 'picked_up_by_driver',
    deliveredByDriver: 'delivered_by_driver',
} as const;

export const warehouseItemStatusCodes = {
    productionReady: 'PRODUCTION_READY',
} as const;
