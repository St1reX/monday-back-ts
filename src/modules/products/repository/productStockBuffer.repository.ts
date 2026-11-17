import type { Prisma } from '@prisma/client';

export class ProductStockBufferRepository {
    async add(
        transaction: Prisma.TransactionClient,
        items: ReadonlyArray<{ productId: number; quantity: number }>,
    ): Promise<void> {
        const quantities = new Map<number, number>();
        for (const { productId, quantity } of items) {
            if (quantity > 0) {
                quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
            }
        }

        for (const [productId, quantity] of [...quantities].sort(([firstId], [secondId]) => firstId - secondId)) {
            await transaction.productStockBuffer.upsert({
                where: { productId },
                create: { productId, quantity },
                update: { quantity: { increment: quantity } },
            });
        }
    }

    async release(transaction: Prisma.TransactionClient, items: Prisma.OrderItemWhereInput): Promise<void> {
        const where = { AND: [items, { stockBufferQuantity: { gt: 0 } }] };
        const quantities = await transaction.orderItem.groupBy({
            by: ['productId'],
            where,
            _sum: { stockBufferQuantity: true },
            orderBy: { productId: 'asc' },
        });
        if (!quantities.length) return;

        await transaction.orderItem.updateMany({ where, data: { stockBufferQuantity: 0 } });
        for (const { productId, _sum } of quantities) {
            await transaction.productStockBuffer.update({
                where: { productId },
                data: { quantity: { decrement: _sum.stockBufferQuantity ?? 0 } },
            });
        }
    }
}
