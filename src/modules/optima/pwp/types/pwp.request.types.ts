import type { z } from 'zod';
import type { pwpStockSchema } from '../pwp.schema.js';

export type PWPStockRequest = z.infer<typeof pwpStockSchema>;
