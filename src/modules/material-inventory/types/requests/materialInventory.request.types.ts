import type { z } from 'zod';
import type {
    addRollSchema,
    getRollsQuerySchema,
    installRollSchema,
    patchRollSchema,
} from '../../schemas/materialInventory.schema.js';

export type AddRollRequest = z.infer<typeof addRollSchema>;

export type GetRollsQuery = z.infer<typeof getRollsQuerySchema>;

export type PatchRollRequest = z.infer<typeof patchRollSchema>;

export type InstallRollRequest = z.infer<typeof installRollSchema>;
