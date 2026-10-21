import { z } from 'zod';

const dataDumpConfigSchema = z.object({
    enabled: z.boolean(),
    hour: z.number().int().min(0).max(23),
    runOnStartup: z.boolean(),
    directory: z.string().min(1),
});

export const dataDumpConfig = dataDumpConfigSchema.parse({
    enabled: true,
    hour: 2,
    runOnStartup: true,
    directory: 'backups/daily-dumps',
});
