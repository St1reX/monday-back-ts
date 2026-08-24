import type { z } from 'zod';
import type {
    assignOrderItemPalletSchema,
    createOrderPalletSchema,
    patchOrderPalletSchema,
    patchOrderPalletStatusSchema,
} from '../schemas/orderPallets.schema.js';

export type CreateOrderPalletRequest = z.infer<typeof createOrderPalletSchema>;

export type PatchOrderPalletRequest = z.infer<typeof patchOrderPalletSchema>;

export type PatchOrderPalletStatusRequest = z.infer<typeof patchOrderPalletStatusSchema>;

export type AssignOrderItemPalletRequest = z.infer<typeof assignOrderItemPalletSchema>;
