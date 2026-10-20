import { z } from 'zod';

const shortagesAutoArchiveConfigSchema = z.object({
    enabled: z.boolean(),
    hour: z.number().int().min(0).max(23),
    archiveAfterHours: z.number().int().positive(),
});

export const shortagesAutoArchiveConfig = shortagesAutoArchiveConfigSchema.parse({
    enabled: true,
    hour: 0,
    archiveAfterHours: 12,
});
