import { z } from 'zod';

const departmentOrdersCompletionConfigSchema = z.object({
    enabled: z.boolean(),
    hour: z.number().int().min(0).max(23),
    runOnStartup: z.boolean(),
});

export const departmentOrdersCompletionConfig = departmentOrdersCompletionConfigSchema.parse({
    enabled: true,
    hour: 0,
    runOnStartup: true,
});
