import { z } from 'zod';
import { nonEmptyStringSchema } from '../../../shared/schemas/common.schema.js';

export const saveUserSettingSchema = z
    .object({
        key: nonEmptyStringSchema.max(100),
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
