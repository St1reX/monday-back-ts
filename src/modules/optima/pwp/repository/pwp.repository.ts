import {
    type OptimaBridgePwp,
    OptimaBridgePwpKind,
    OptimaBridgePwpState,
} from '@prisma/client';

import { prisma } from '../../../../config/prisma.js';
import type { OptimaBridgeOperationResponse } from '../../../../infrastructure/integrations/optima-bridge/types/optima-bridge.response.types.js';
import type { ListPwpQuery, PWPStockRequest } from '../types/pwp.request.types.js';
import type { PWPItemResponse } from '../types/pwp.response.types.js';

export class PWPRepository {
    async findPwpPage(query: ListPwpQuery, departmentSlugs: string[]) {
        // Prisma does not support checking whether an array is a subset of another array.
        const [items, counts] = await prisma.$transaction([
            prisma.$queryRaw<OptimaBridgePwp[]>`
                SELECT id, operation_id AS "operationId", kind, state,
                    department_slugs AS "departmentSlugs", created_at AS "createdAt",
                    updated_at AS "updatedAt", finished_at AS "finishedAt"
                FROM optima_bridge_pwp
                WHERE department_slugs <@ ${departmentSlugs}::text[]
                ORDER BY created_at DESC, id DESC
                LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
            `,
            prisma.$queryRaw<Array<{ total: bigint }>>`
                SELECT COUNT(*) AS total
                FROM optima_bridge_pwp
                WHERE department_slugs <@ ${departmentSlugs}::text[]
            `,
        ]);

        return { items, total: Number(counts[0]!.total) };
    }

    createPwp(operationId: string, kind: OptimaBridgePwpKind, departmentSlugs: string[], items: PWPItemResponse[]) {
        return prisma.optimaBridgePwp.create({
            data: { operationId, kind, state: OptimaBridgePwpState.Queued, departmentSlugs, items: { create: items } },
        });
    }

    findPwp(operationId: string) {
        return prisma.optimaBridgePwp.findUnique({
            where: { operationId },
            include: {
                items: {
                    orderBy: { id: 'asc' },
                    select: { productId: true, skuCode: true, model: true, quantity: true },
                },
            },
        });
    }

    updateStatus(operationId: string, state: OptimaBridgeOperationResponse['state']) {
        const finished = state === OptimaBridgePwpState.Completed || state === OptimaBridgePwpState.Failed || state === OptimaBridgePwpState.NeedsReconciliation;
        return prisma.optimaBridgePwp.update({
            where: { operationId },
            data: { state, finishedAt: finished ? new Date() : null },
        });
    }

    findProducts(productIds: number[], departmentSlugs?: string[]) {
        return prisma.product.findMany({
            where: { id: { in: productIds }, department: departmentSlugs ? { slug: { in: departmentSlugs } } : undefined },
            select: { id: true, skuCode: true, model: true, currentStock: true, department: { select: { slug: true } } },
        });
    }

    async updateStock(products: PWPStockRequest['products'], operation: OptimaBridgePwpKind, departmentSlugs: string[]): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            // Acquire product locks in the same order for overlapping requests.
            for (const { productId, quantity } of [...products].sort((a, b) => a.productId - b.productId)) {
                const where = { id: productId, department: { slug: { in: departmentSlugs } } };
                if (operation === OptimaBridgePwpKind.add) {
                    await transaction.product.updateMany({
                        where: { ...where, currentStock: null },
                        data: { currentStock: 0 },
                    });
                }

                await transaction.product.update({
                    where,
                    data: { currentStock: operation === OptimaBridgePwpKind.add ? { increment: quantity } : quantity },
                    select: { id: true },
                });
            }
        }, { maxWait: 10_000, timeout: 30_000 });
    }
}
