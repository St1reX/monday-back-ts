import type { OrderContractor } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import { contractorCourierLabels } from '../constants/contractorCouriers.const.js';
import type { ContractorResponse } from '../types/responses/contractors.response.types.js';

export function toContractorResponse(
    contractor: OrderContractor,
): ContractorResponse {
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
        latitude: contractor.latitude,
        longitude: contractor.longitude,
        preferredCourier: contractor.preferredCourier,
        preferredCourierLabel:
            contractorCourierLabels[contractor.preferredCourier],
        active: contractor.active,
        sortOrder: contractor.sortOrder,
        createdAt: moment(contractor.createdAt).toISOString(),
        updatedAt: moment(contractor.updatedAt).toISOString(),
    };
}
