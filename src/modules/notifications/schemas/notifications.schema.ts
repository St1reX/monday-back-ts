import { z } from 'zod';
import { positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export const notificationIdSchema = z.object({
    id: positiveIntSchema,
});
