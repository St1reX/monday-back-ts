import type { Laser } from '@prisma/client';
import type { LaserResponse } from '../types/lasers.response.types.js';

export function toLaserResponse(laser: Laser): LaserResponse {
    return {
        id: laser.id,
        name: laser.name,
        description: laser.description,
        active: laser.active,
        sortOrder: laser.sortOrder,
        createdAt: laser.createdAt.toISOString(),
        updatedAt: laser.updatedAt.toISOString(),
    };
}
