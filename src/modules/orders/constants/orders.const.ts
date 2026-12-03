import { statusScopes } from '../../statuses/constants/statuses.const.js';

export const orderStatusScope = statusScopes.department_order;
export const orderItemStatusScope = statusScopes.department_item;
export const laserStatusScope = statusScopes.laser;

export const orderStatusCodes = {
    active: 'ACTIVE',
    sentToWarehouse: 'SENT_TO_WAREHOUSE',
    archived: 'ARCHIVED',
} as const;

export const laserStatusCodes = {
    waiting: 'LASER_WAITING',
    cut: 'LASER_CUT',
} as const;

export const orderSocketEvents = {
    ordersChanged: 'department_orders_changed',
    itemsChanged: 'orders_items_changed',
    cuttingPalletsChanged: 'cutting_pallets_changed',
} as const;
