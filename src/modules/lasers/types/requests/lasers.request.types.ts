import type { z } from 'zod';
import type {
    addLaserSchema,
    laserHistoryQuerySchema,
    patchLaserSchema,
} from '../../schemas/lasers.schema.js';

export type AddLaserRequest = z.infer<typeof addLaserSchema>;

export type PatchLaserRequest = z.infer<typeof patchLaserSchema>;

export type LaserHistoryQuery = z.infer<typeof laserHistoryQuerySchema>;
