import type { OrderContractorCourier } from '@prisma/client';

export const warehouseCouriers = {
    gls: 'gls',
    inpost: 'inpost',
} as const satisfies Record<OrderContractorCourier, OrderContractorCourier>;

export type WarehouseCourier = OrderContractorCourier;
