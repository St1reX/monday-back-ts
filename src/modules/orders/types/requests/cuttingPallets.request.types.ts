import type { z } from 'zod';
import {
    assignCuttingPalletItemSchema,
    createCuttingPalletSchema,
} from '../../schemas/cuttingPallets.schema.js';

export type CreateCuttingPalletRequest = z.infer<typeof createCuttingPalletSchema>;
export type AssignCuttingPalletItemRequest = z.infer<typeof assignCuttingPalletItemSchema>;
