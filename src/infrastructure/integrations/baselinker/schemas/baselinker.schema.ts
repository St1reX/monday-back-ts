import { z } from 'zod';

export const baseLinkerOrderSchema = z.object({
    order_id: z.int().positive(),
    products: z.array(z.object({
        sku: z.string().trim().min(1),
        quantity: z.int32().positive(),
    })),
});

export const baseLinkerOrdersResponseSchema = z.object({
    orders: z.array(baseLinkerOrderSchema),
});
