import type { ProductionSite, Warehouse } from '@prisma/client';
import moment from '../../../shared/utils/formatDate.js';
import type { LocationResponse } from '../types/responses/locations.response.types.js';

type Location = Warehouse | ProductionSite;

export function toLocationResponse(location: Location): LocationResponse {
    return {
        id: location.id,
        slug: location.slug,
        name: location.name,
        shortcut: location.shortcut,
        street: location.street,
        buildingNumber: location.buildingNumber,
        city: location.city,
        postalCode: location.postalCode,
        countryCode: location.countryCode,
        latitude: location.latitude,
        longitude: location.longitude,
        active: location.active === 1,
        createdAt: moment(location.createdAt).toISOString(),
        updatedAt: moment(location.updatedAt).toISOString(),
    };
}
