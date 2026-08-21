import type { OrderContractorCourier } from '../../../shared/constants/orderContractors.js';

export type GetContractorsQuery = {
    active: boolean;
};

export type AddContractorRequest = {
    name: string;
    photo?: string | null;
    email?: string | null;
    phone?: string | null;
    street?: string | null;
    buildingNumber?: string | null;
    city?: string | null;
    postalCode?: string | null;
    country?: string;
    preferredCourier?: OrderContractorCourier;
    sortOrder?: number;
    active?: boolean;
};

export type PatchContractorRequest = Partial<AddContractorRequest>;
