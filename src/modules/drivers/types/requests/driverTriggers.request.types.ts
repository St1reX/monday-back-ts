import type { z } from 'zod';
import type {
    addDriverTriggerSchema,
    getDriverTriggersQuerySchema,
    patchDriverTriggerSchema,
} from '../../schemas/driverTriggers.schema.js';

export type AddDriverTriggerRequest = z.infer<typeof addDriverTriggerSchema>;
export type PatchDriverTriggerRequest = z.infer<typeof patchDriverTriggerSchema>;
export type GetDriverTriggersQuery = z.infer<typeof getDriverTriggersQuerySchema>;
