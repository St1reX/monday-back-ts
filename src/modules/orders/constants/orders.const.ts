export const orderStatusScope = 'department_order';
export const orderItemStatusScope = 'department_item';
export const laserStatusScope = 'laser';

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
    waiting: 'LASER_WAITING',
    cut: 'LASER_CUT',
} as const;

export const cuttingPalletStatusByDepartment: Record<string, string> = {
    progi: 'CUT',
    blotniki: 'LASER_CUT',
    opaski: 'IN_PROGRESS',
    ss: 'LASER_CUT',
};

const readyItemStatusByDepartment: Record<string, string> = {
    blotniki: orderItemStatusCodes.packed,
    opaski: orderItemStatusCodes.packed,
    progi: orderItemStatusCodes.done,
    ss: orderItemStatusCodes.packed,
};

export function getReadyItemStatusCode(departmentSlug: string): string {
    return readyItemStatusByDepartment[departmentSlug]!;
}
