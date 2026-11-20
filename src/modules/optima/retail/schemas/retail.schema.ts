import { z } from 'zod';

export const retailStockQuerySchema = z.object({
    products: z.string().trim()
        .regex(/^\[.+\]$/, 'Oczekiwany format: [SKU|ilość,SKU|ilość].')
        .transform((value) => value.slice(1, -1).split(',').map((entry) => entry.split('|')))
        .pipe(z.array(z.tuple([
            z.string().trim().min(1),
            z.string().trim().regex(/^\d+$/).transform(Number).pipe(z.int32().positive()),
        ]).transform(([skuCode, quantity]) => ({ skuCode, quantity }))).min(1))
        .superRefine((products, context) => {
            const skuCodes = new Set<string>();

            products.forEach(({ skuCode }, index) => {
                if (skuCodes.has(skuCode)) {
                    context.addIssue({
                        code: 'custom',
                        path: [index, 'skuCode'],
                        message: 'SKU może wystąpić w żądaniu tylko raz.',
                    });
                }
                skuCodes.add(skuCode);
            });
        }),
});
