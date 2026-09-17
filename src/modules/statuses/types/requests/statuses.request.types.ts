import type { z } from 'zod';
import type {
    addStatusSchema,
    getStatusesQuerySchema,
    patchStatusSchema,
} from '../../schemas/statuses.schema.js';

export type AddStatusRequest = z.infer<typeof addStatusSchema>;

export type PatchStatusRequest = z.infer<typeof patchStatusSchema>;

export type GetStatusesQuery = z.infer<typeof getStatusesQuerySchema>;
