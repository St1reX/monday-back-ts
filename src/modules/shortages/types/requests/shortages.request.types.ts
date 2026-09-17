import type { z } from 'zod';
import type {
    createShortageSchema,
    getShortagesQuerySchema,
    moveShortageDepartmentSchema,
    patchShortageSchema,
    patchShortageStatusSchema,
} from '../../schemas/shortages.schema.js';

export type GetShortagesQuery = z.infer<typeof getShortagesQuerySchema>;

export type CreateShortageRequest = z.infer<typeof createShortageSchema>;

export type PatchShortageRequest = z.infer<typeof patchShortageSchema>;

export type PatchShortageStatusRequest = z.infer<typeof patchShortageStatusSchema>;

export type MoveShortageDepartmentRequest = z.infer<typeof moveShortageDepartmentSchema>;
