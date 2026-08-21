import type { OrderContractorCourier } from '../../../shared/constants/orderContractors.js';

export type ContractorResponse = {
    id: number;
    name: string;
    photo: string | null;
    email: string | null;
    phone: string | null;
    street: string | null;
    buildingNumber: string | null;
    city: string | null;
    postalCode: string | null;
    country: string;
    preferredCourier: OrderContractorCourier;
    active: boolean;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
};

export type DeleteContractorResponse = {
    message: string;
};
