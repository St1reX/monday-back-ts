export const orderStatusScope = 'department_order';

export const orderStatusCodes = {
    active: 'ACTIVE',
    sentToWarehouse: 'SENT_TO_WAREHOUSE',
    archived: 'ARCHIVED',
} as const;

export type OrderStatusCode = typeof orderStatusCodes[keyof typeof orderStatusCodes];
