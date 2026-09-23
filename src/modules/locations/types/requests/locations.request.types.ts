import type { z } from 'zod';
import type {
    addLocationSchema,
    getLocationsQuerySchema,
    patchLocationSchema,
} from '../../schemas/locations.schema.js';

export type AddLocationRequest = z.infer<typeof addLocationSchema>;

export type GetLocationsQuery = z.infer<typeof getLocationsQuerySchema>;

export type PatchLocationRequest = z.infer<typeof patchLocationSchema>;
