import type { z } from 'zod';
import type {
    getStatusesQuerySchema,
    patchStatusColorSchema,
} from '../../schemas/statuses.schema.js';

export type PatchStatusColorRequest = z.infer<typeof patchStatusColorSchema>;

export type GetStatusesQuery = z.infer<typeof getStatusesQuerySchema>;
