import { z } from 'zod';
import { nonEmptyStringSchema } from '../../../shared/schemas/common.schema.js';

export const publicWarehouseOrderParamsSchema = z.object({
    publicToken: nonEmptyStringSchema.uuid(),
});
