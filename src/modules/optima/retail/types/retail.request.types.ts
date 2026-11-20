import type { z } from 'zod';
import type { retailStockQuerySchema } from '../schemas/retail.schema.js';

export type RetailStockRequest = z.infer<typeof retailStockQuerySchema>;
