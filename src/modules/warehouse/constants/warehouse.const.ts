import type { WarehouseOrderType } from '@prisma/client';

import { statusScopes } from '../../statuses/constants/statuses.const.js';

export type { WarehouseOrderType } from '@prisma/client';

export const warehouseOrderStatusScope = statusScopes.warehouse_order;
export const warehouseItemStatusScope = statusScopes.warehouse_item;
export const warehousePackageStatusScope = statusScopes.warehouse_package;

export const warehouseOrderStatusCodes = {
    new: 'NEW',
    readyForCollection: 'READY_FOR_COLLECTION',
    collecting: 'COLLECTING',
    inProductionShortages: 'IN_PRODUCTION_SHORTAGES',
    waitingForTransport: 'WAITING_FOR_TRANSPORT',
    shipped: 'SHIPPED',
} as const;

export const warehouseItemStatusCodes = {
    notCollected: 'NOT_COLLECTED',
    collected: 'COLLECTED',
    inProduction: 'IN_PRODUCTION',
    productionReady: 'PRODUCTION_READY',
    error: 'ERROR',
} as const;

export const warehousePackageStatusCodes = {
    notReady: 'NOT_READY',
    ready: 'READY',
} as const;

export const virtualWarehousePackageName = 'P01';

export const warehouseOrderTypes = {
    bulk: 'BULK',
    small: 'SMALL',
    internal: 'INTERNAL',
} as const satisfies Record<Lowercase<WarehouseOrderType>, WarehouseOrderType>;

export const publicWarehouseItemReadiness = {
    ready: 'ready',
    production: 'production',
} as const;

export type PublicWarehouseItemReadiness =
    (typeof publicWarehouseItemReadiness)[keyof typeof publicWarehouseItemReadiness];

export function warehouseOrderUsesPackages(orderType: WarehouseOrderType): boolean {
    return orderType === warehouseOrderTypes.small;
}

export function warehouseOrderUsesPallets(orderType: WarehouseOrderType): boolean {
    return orderType === warehouseOrderTypes.bulk;
}
