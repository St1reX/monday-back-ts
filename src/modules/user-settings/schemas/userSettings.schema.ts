import { z } from 'zod';

export const saveUserSettingSchema = z
    .object({
        key: z.string().trim().min(1).max(100),
        value: z.unknown(),
    })
    .transform((input) => ({
        key: input.key,
        value:
            input.value === null
                ? null
                : typeof input.value === 'object'
                  ? JSON.stringify(input.value)
                  : String(input.value),
    }));
