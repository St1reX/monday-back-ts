import type { PalletType } from '@prisma/client';
import { getPalletConstructionWeight } from '../constants/pallets.const.js';

type PalletWeightInput = {
    manualWeightKg: number | null;
    type: PalletType | null;
    extraWeight: number | null;
};

export function getPalletTotalWeightKg(pallet: PalletWeightInput, productsWeightKg: number): number {
    return pallet.manualWeightKg ??
        productsWeightKg + getPalletConstructionWeight(pallet.type) + (pallet.extraWeight ?? 0);
}
