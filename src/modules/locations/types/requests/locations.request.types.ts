import type { z } from 'zod';
import type {
    addLocationSchema,
    patchLocationSchema,
} from '../../schemas/locations.schema.js';

export type AddLocationRequest = z.infer<typeof addLocationSchema>;

export type PatchLocationRequest = z.infer<typeof patchLocationSchema>;
