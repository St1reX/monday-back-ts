import type { z } from 'zod';
import type {
    addScheduleEntrySchema,
    getScheduleEntriesQuerySchema,
    patchScheduleEntrySchema,
} from '../../schemas/schedule.schema.js';

export type GetScheduleEntriesQuery = z.infer<typeof getScheduleEntriesQuerySchema>;

export type AddScheduleEntryRequest = z.infer<typeof addScheduleEntrySchema>;

export type PatchScheduleEntryRequest = z.infer<typeof patchScheduleEntrySchema>;
