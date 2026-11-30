import { z } from 'zod';

export const retailStockQuerySchema = z.object({
    order: z.string().trim().regex(/^\d+$/).transform(Number).pipe(z.int().positive()),
});
