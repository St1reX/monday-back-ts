import type { z } from 'zod';
import type {
    createEditableStatusSchema,
    getStatusesQuerySchema,
    patchEditableStatusSchema,
} from '../../schemas/statuses.schema.js';

export type CreateEditableStatusRequest = z.infer<typeof createEditableStatusSchema>;
export type PatchEditableStatusRequest = z.infer<typeof patchEditableStatusSchema>;

export type GetStatusesQuery = z.infer<typeof getStatusesQuerySchema>;
