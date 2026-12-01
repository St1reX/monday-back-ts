import { z } from 'zod';
import { positiveIntSchema } from '../../../../shared/schemas/common.schema.js';

export const listPwpQuerySchema = z.object({
    page: positiveIntSchema.default(1),
    pageSize: positiveIntSchema.max(100).default(25),
});

export const pwpOperationParamsSchema = z.object({
    operationId: z.string().trim().min(1),
});

export const pwpStockSchema = z.object({
    products: z.array(z.object({
        productId: z.int32().positive(),
        quantity: z.int32().nonnegative(),
    })).min(1).superRefine((products, context) => {
        const productIds = new Set<number>();
        products.forEach(({ productId }, index) => {
            if (productIds.has(productId)) {
                context.addIssue({
                    code: 'custom',
                    path: [index, 'productId'],
                    message: 'Produkt może wystąpić w żądaniu tylko raz.',
                });
            }
            productIds.add(productId);
        });
    }),
});
