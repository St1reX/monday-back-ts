export const warehouseCouriers = {
    gls: 'gls',
    inpost: 'inpost',
} as const;

export type WarehouseCourier = typeof warehouseCouriers[keyof typeof warehouseCouriers];
