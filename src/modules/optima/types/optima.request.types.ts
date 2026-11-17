import type { z } from 'zod';
import type { pwpStockSchema } from '../optima.schema.js';

export type PWPStockRequest = z.infer<typeof pwpStockSchema>;
