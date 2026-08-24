import { z } from 'zod';

export const publicWarehouseOrderParamsSchema = z.object({
    publicToken: z.string().uuid(),
});
