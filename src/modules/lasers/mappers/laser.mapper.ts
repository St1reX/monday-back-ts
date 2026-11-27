import type { LaserWithProductionSite } from '../repository/lasers.repository.js';
import { toLocationResponse } from '../../locations/mappers/location.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import type { LaserResponse } from '../types/responses/lasers.response.types.js';

export function toLaserResponse(laser: LaserWithProductionSite): LaserResponse {
    return {
        id: laser.id,
        name: laser.name,
        productionSiteId: laser.productionSiteId,
        productionSite: laser.productionSite ? toLocationResponse(laser.productionSite) : null,
        description: laser.description,
        color: laser.color,
        active: laser.active,
        sortOrder: laser.sortOrder,
        createdAt: moment(laser.createdAt).toISOString(),
        updatedAt: moment(laser.updatedAt).toISOString(),
    };
}
