import type { OrderContractor } from '@prisma/client';
import type { OrderContractorCourier } from '../../../shared/constants/orderContractors.js';
import type { ContractorResponse } from '../types/contractors.response.types.js';

export function toContractorResponse(contractor: OrderContractor): ContractorResponse {
    return {
        id: contractor.id,
        name: contractor.name,
        photo: contractor.photo,
        email: contractor.email,
        phone: contractor.phone,
        street: contractor.street,
        buildingNumber: contractor.buildingNumber,
        city: contractor.city,
        postalCode: contractor.postalCode,
        country: contractor.country,
        preferredCourier: contractor.preferredCourier as OrderContractorCourier,
        active: contractor.active,
        sortOrder: contractor.sortOrder,
        createdAt: contractor.createdAt.toISOString(),
        updatedAt: contractor.updatedAt.toISOString(),
    };
}
