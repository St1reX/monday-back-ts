import type { z } from 'zod';
import type { pwpStockSchema } from '../schemas/pwp.schema.js';

export type PWPStockRequest = z.infer<typeof pwpStockSchema>;
