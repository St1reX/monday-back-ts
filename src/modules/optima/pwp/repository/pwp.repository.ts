import {
    OptimaBridgePwpKind,
    OptimaBridgePwpState,
    type Prisma,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { prisma } from '../../../../config/prisma.js';
import type { ListPwpQuery, PWPStockRequest } from '../types/pwp.request.types.js';
import type { PWPPageResponse } from '../types/pwp.response.types.js';

const pwpSummary = {
    id: true, operationId: true, kind: true, state: true, createdAt: true, updatedAt: true, finishedAt: true,
} satisfies Prisma.OptimaBridgePwpSelect;

const pwpItems = { productId: true, skuCode: true, model: true, quantity: true };

export class PWPRepository {
    async findPwpPage(query: ListPwpQuery, departmentSlugs: string[]) {
        // Prisma does not support checking whether an array is a subset of another array.
        const [items, [counts]] = await prisma.$transaction([
            prisma.$queryRaw<PWPPageResponse['items']>`
                SELECT id, operation_id AS "operationId", kind, state,
                    department_slugs AS "departmentSlugs", created_at AS "createdAt",
                    updated_at AS "updatedAt", finished_at AS "finishedAt"
                FROM optima_bridge_pwp
                WHERE department_slugs <@ ${departmentSlugs}::text[]
                ORDER BY created_at DESC, id DESC
                LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
            `,
            prisma.$queryRaw<[{ total: bigint; inProgress: bigint; completed: bigint; needsAttention: bigint }]>`
                SELECT COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE state IN ('Queued', 'Validating', 'CreatingPwp')) AS "inProgress",
                    COUNT(*) FILTER (WHERE state = 'Completed') AS completed,
                    COUNT(*) FILTER (WHERE state IN ('Failed', 'NeedsReconciliation')) AS "needsAttention"
                FROM optima_bridge_pwp
                WHERE department_slugs <@ ${departmentSlugs}::text[]
            `,
        ], { isolationLevel: 'RepeatableRead' });

        return {
            items,
            total: Number(counts.total),
            stats: {
                inProgress: Number(counts.inProgress),
                completed: Number(counts.completed),
                needsAttention: Number(counts.needsAttention),
            },
        };
    }

    createPwp(input: Prisma.OptimaBridgePwpCreateInput, transaction: Prisma.TransactionClient = prisma) {
        return transaction.optimaBridgePwp.create({
            data: input,
            select: { operationId: true, state: true },
        });
    }

    findPwp(operationId: string) {
        return prisma.optimaBridgePwp.findUnique({
            where: { operationId },
            select: {
                ...pwpSummary,
                departmentSlugs: true,
                items: {
                    orderBy: { id: 'asc' },
                    select: pwpItems,
                },
            },
        });
    }

    async claimBatch(batchSize: number) {
        return prisma.$transaction(async (transaction) => {
            const leaseToken = randomUUID();
            const claimed = await transaction.$queryRaw<Array<{ id: number }>>`
                WITH ready AS (
                    SELECT id FROM optima_bridge_pwp
                    WHERE next_attempt_at <= timezone('UTC', CURRENT_TIMESTAMP)
                    ORDER BY next_attempt_at, id
                    LIMIT ${batchSize}
                    FOR UPDATE SKIP LOCKED
                )
                UPDATE optima_bridge_pwp AS pwp
                SET next_attempt_at = timezone('UTC', CURRENT_TIMESTAMP) + INTERVAL '2 minutes',
                    lease_token = ${leaseToken}
                FROM ready WHERE pwp.id = ready.id
                RETURNING pwp.id
            `;
            if (!claimed.length) {
                const next = await transaction.optimaBridgePwp.findFirst({
                    where: { nextAttemptAt: { not: null } },
                    orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }],
                    select: { nextAttemptAt: true },
                });
                return { jobs: [], wakeAt: next?.nextAttemptAt ?? null };
            }

            const jobs = await transaction.optimaBridgePwp.findMany({
                where: { id: { in: claimed.map(({ id }) => id) } },
                include: { items: { orderBy: { id: 'asc' }, select: pwpItems } },
            });
            return { jobs, wakeAt: null };
        });
    }

    updateClaim(job: { id: number; leaseToken: string | null }, data: Prisma.OptimaBridgePwpUpdateManyMutationInput) {
        return prisma.optimaBridgePwp.updateMany({
            where: { id: job.id, leaseToken: job.leaseToken, nextAttemptAt: { not: null } },
            data: { ...data, leaseToken: null },
        });
    }

    findProducts(productIds: number[], departmentSlugs?: string[], transaction: Prisma.TransactionClient = prisma) {
        return transaction.product.findMany({
            where: { id: { in: productIds }, department: departmentSlugs ? { slug: { in: departmentSlugs } } : undefined },
            select: { id: true, skuCode: true, model: true, currentStock: true, department: { select: { slug: true } } },
        });
    }

    async completeWithStock(job: {
        id: number;
        leaseToken: string | null;
        kind: OptimaBridgePwpKind;
        departmentSlugs: string[];
        items: PWPStockRequest['products'];
    }): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const finished = await transaction.optimaBridgePwp.updateMany({
                where: { id: job.id, leaseToken: job.leaseToken, nextAttemptAt: { not: null } },
                data: {
                    state: OptimaBridgePwpState.Completed, finishedAt: new Date(), nextAttemptAt: null,
                    leaseToken: null, failureCount: 0,
                },
            });
            if (!finished.count) return;

            // Acquire product locks in the same order for overlapping requests.
            for (const { productId, quantity } of [...job.items].sort((a, b) => a.productId - b.productId)) {
                const where = { id: productId, department: { slug: { in: job.departmentSlugs } } };
                if (job.kind === OptimaBridgePwpKind.add) {
                    await transaction.product.updateMany({
                        where: { ...where, currentStock: null },
                        data: { currentStock: 0 },
                    });
                }

                await transaction.product.update({
                    where,
                    data: { currentStock: job.kind === OptimaBridgePwpKind.add ? { increment: quantity } : quantity },
                    select: { id: true },
                });
            }
        }, { maxWait: 10_000, timeout: 30_000 });
    }
}
