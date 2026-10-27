import type { Laser } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import type { LaserResponse } from '../types/responses/lasers.response.types.js';

export function toLaserResponse(laser: Laser): LaserResponse {
    return {
        id: laser.id,
        name: laser.name,
        description: laser.description,
        color: laser.color,
        active: laser.active,
        sortOrder: laser.sortOrder,
        createdAt: moment(laser.createdAt).toISOString(),
        updatedAt: moment(laser.updatedAt).toISOString(),
    };
}
