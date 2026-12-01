import type { z } from 'zod';
import type { listPwpQuerySchema, pwpStockSchema } from '../schemas/pwp.schema.js';

export type ListPwpQuery = z.infer<typeof listPwpQuerySchema>;
export type PWPStockRequest = z.infer<typeof pwpStockSchema>;
