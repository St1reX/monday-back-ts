import type { PalletType } from '@prisma/client';

import { statusScopes } from '../../statuses/constants/statuses.const.js';

export const palletStatusScope = statusScopes.pallet;

export const palletStatusCodes = {
    inProgress: 'in_progress',
    waitingForDriverPickup: 'waiting_for_driver_pickup',
    pickedUpByDriver: 'picked_up_by_driver',
    deliveredByDriver: 'delivered_by_driver',
} as const;

export const palletItemSourceTypes = {
    order: 'order',
    warehouse: 'warehouse',
} as const;

export const palletConstructionWeights: Record<PalletType, number> = {
    EuPaleta: 25,
    Skrzynia: 65,
};

export function getPalletConstructionWeight(type: PalletType | null): number {
    return type ? palletConstructionWeights[type] : 0;
}

export type PalletItemSourceType =
    (typeof palletItemSourceTypes)[keyof typeof palletItemSourceTypes];

export const palletSocketEvents = {
    changed: 'pallets_changed',
} as const;
