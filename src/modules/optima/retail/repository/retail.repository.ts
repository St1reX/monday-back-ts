import { prisma } from '../../../../config/prisma.js';
import type { RetailStockRequest } from '../types/retail.request.types.js';

export class RetailRepository {
    async subtractStock(products: RetailStockRequest['products']): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const stockChanges = [];

            for (const { skuCode, quantity } of products) {
                const product = await transaction.product.findUnique({
                    where: { skuCode },
                    select: { id: true },
                });
                if (!product) continue;

                stockChanges.push({ productId: product.id, quantity });
            }

            // Use the same lock order as PWP for overlapping stock updates.
            stockChanges.sort((a, b) => a.productId - b.productId);

            for (const { productId, quantity } of stockChanges) {
                await transaction.product.updateMany({
                    where: { id: productId, currentStock: null },
                    data: { currentStock: 0 },
                });
                await transaction.product.updateMany({
                    where: { id: productId },
                    data: { currentStock: { decrement: quantity } },
                });
            }
        }, { maxWait: 10_000, timeout: 30_000 });
    }
}
