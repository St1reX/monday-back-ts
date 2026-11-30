import { prisma } from '../../../../config/prisma.js';
import type { OptimaBridgeOperationResponse } from '../../../../infrastructure/integrations/optima-bridge/types/optima-bridge.response.types.js';
import type { PWPStockRequest } from '../types/pwp.request.types.js';

export class PWPRepository {
    createPwp(operationId: string, kind: 'add' | 'set', departmentSlugs: string[]) {
        return prisma.optimaBridgePwp.create({
            data: { operationId, kind, state: 'Queued', departmentSlugs },
        });
    }

    findPwp(operationId: string) {
        return prisma.optimaBridgePwp.findUnique({ where: { operationId } });
    }

    updateStatus(operationId: string, state: OptimaBridgeOperationResponse['state']) {
        const finished = state === 'Completed' || state === 'Failed' || state === 'NeedsReconciliation';
        return prisma.optimaBridgePwp.update({
            where: { operationId },
            data: { state, finishedAt: finished ? new Date() : null },
        });
    }

    findAccessibleProducts(productIds: number[], departmentSlugs: string[]) {
        return prisma.product.findMany({
            where: { id: { in: productIds }, department: { slug: { in: departmentSlugs } } },
            select: { id: true, skuCode: true, currentStock: true, department: { select: { slug: true } } },
        });
    }

    async updateStock(products: PWPStockRequest['products'], operation: 'add' | 'set', departmentSlugs: string[]): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            // Acquire product locks in the same order for overlapping requests.
            for (const { productId, quantity } of [...products].sort((a, b) => a.productId - b.productId)) {
                const where = { id: productId, department: { slug: { in: departmentSlugs } } };
                if (operation === 'add') {
                    await transaction.product.updateMany({
                        where: { ...where, currentStock: null },
                        data: { currentStock: 0 },
                    });
                }

                await transaction.product.update({
                    where,
                    data: { currentStock: operation === 'add' ? { increment: quantity } : quantity },
                    select: { id: true },
                });
            }
        }, { maxWait: 10_000, timeout: 30_000 });
    }
}
