import { OptimaBridgePwpState } from '@prisma/client';

import { errorLogger } from '../../../../config/logger/errorLogger.js';
import { AppError } from '../../../../errors/errors.js';
import { OptimaBridgeClient } from '../../../../infrastructure/integrations/optima-bridge/optima-bridge.client.js';
import { PWPRepository } from '../repository/pwp.repository.js';

const repository = new PWPRepository();
const bridge = new OptimaBridgeClient();
const batchSize = 4;
const batchIntervalMs = 1_000;
const fallbackIntervalMs = 60_000;
const maxFailures = 10;

type PwpJob = Awaited<ReturnType<PWPRepository['claimBatch']>>['jobs'][number];

let started = false;
let wakePending = false;
let timer: NodeJS.Timeout | undefined;
let scheduledAt = 0;
let nextBatchAt = 0;
let running: Promise<void> | undefined;

export function startPwpWorker(): void {
    if (started) return;
    started = true;
    schedule(0);
}

export async function stopPwpWorker(): Promise<void> {
    started = false;
    wakePending = false;
    clearTimeout(timer);
    timer = undefined;
    await running;
}

export function wakePwpWorker(): void {
    if (!started) return;
    if (running) {
        wakePending = true;
    } else if (!timer || scheduledAt > Date.now() + 1_000) {
        schedule(0);
    }
}

function schedule(delayMs: number): void {
    if (!started) return;
    clearTimeout(timer);
    const waitMs = Math.max(delayMs, Math.ceil(nextBatchAt - performance.now()));
    scheduledAt = Date.now() + waitMs;
    timer = setTimeout(() => {
        timer = undefined;
        running = runBatch().finally(() => { running = undefined; });
    }, waitMs);
    timer.unref();
}

async function runBatch(): Promise<void> {
    let delayMs = fallbackIntervalMs;
    try {
        const { jobs, wakeAt } = await repository.claimBatch(batchSize);
        if (jobs.length) {
            nextBatchAt = performance.now() + batchIntervalMs;
            const results = await Promise.allSettled(jobs.map(processJob));
            results.forEach((result, index) => {
                if (result.status === 'rejected') {
                    errorLogger.error({
                        message: 'Nie udało się zapisać próby PWP. Zadanie wróci do kolejki po wygaśnięciu rezerwacji.',
                        operationId: jobs[index]?.operationId,
                        cause: result.reason,
                    });
                }
            });
            delayMs = 0;
        } else if (wakeAt) {
            delayMs = Math.min(fallbackIntervalMs, Math.max(1_000, wakeAt.getTime() - Date.now()));
        }
    } catch (error) {
        errorLogger.error({ message: 'Nie udało się pobrać zadań PWP.', cause: error });
    } finally {
        // A producer can commit while the worker is querying for the next due job.
        schedule(wakePending ? 0 : delayMs);
        wakePending = false;
    }
}

async function processJob(job: PwpJob): Promise<void> {
    try {
        if (job.bridgeCompletedAt) {
            await repository.completeWithStock(job);
            return;
        }

        if (!job.bridgeOperationId) {
            if (!job.warehouseCode || !job.items.length) {
                await finish(job, OptimaBridgePwpState.NeedsReconciliation, 'Brakuje danych zlecenia PWP.');
                return;
            }
            const queued = await bridge.queuePwp(job.kind, {
                warehouseCode: job.warehouseCode,
                items: job.items.map(({ skuCode, quantity }) => ({ sku: skuCode, quantity })),
            }, `monday-pwp-${job.kind}-${job.operationId}`);
            await repository.updateClaim(job, {
                bridgeOperationId: queued.operationId,
                failureCount: 0,
                nextAttemptAt: nextAttempt(15_000),
            });
            return;
        }

        const result = await bridge.getOperation(job.bridgeOperationId);
        switch (result.state) {
            case OptimaBridgePwpState.Completed:
                if (job.updateLocalStock === null) {
                    await finish(job, OptimaBridgePwpState.NeedsReconciliation, 'Optima potwierdziła historyczne PWP. Brakuje informacji o wymaganej zmianie lokalnego stanu lub pozycjach PWP.');
                } else if (job.updateLocalStock) {
                    // Persist the confirmation so recovering a failed stock update only uses PostgreSQL.
                    const now = new Date();
                    await repository.updateClaim(job, { bridgeCompletedAt: now, nextAttemptAt: now, failureCount: 0 });
                } else {
                    await finish(job, OptimaBridgePwpState.Completed);
                }
                break;
            case OptimaBridgePwpState.Failed:
            case OptimaBridgePwpState.NeedsReconciliation:
                await finish(job, result.state, 'Optima Bridge zakończył przetwarzanie PWP.', result.errors);
                break;
            default:
                await repository.updateClaim(job, {
                    state: result.state,
                    failureCount: 0,
                    pollCount: { increment: 1 },
                    nextAttemptAt: nextAttempt(Math.min(300_000, 30_000 * 2 ** Math.min(job.pollCount, 4))),
                });
        }
    } catch (error) {
        const status = error instanceof AppError ? error.details?.providerStatus : undefined;
        const permanent = typeof status === 'number' && status >= 400 && status < 500
            && ![408, 425, 429].includes(status) && !(job.bridgeOperationId && status === 404);
        const failureCount = job.failureCount + 1;
        if (permanent || failureCount >= maxFailures) {
            const state = permanent && !job.bridgeOperationId && status !== 409
                ? OptimaBridgePwpState.Failed
                : OptimaBridgePwpState.NeedsReconciliation;
            await finish(job, state, 'Zatrzymano automatyczne próby PWP.', error);
            return;
        }
        await repository.updateClaim(job, {
            failureCount,
            nextAttemptAt: nextAttempt(Math.min(600_000, 30_000 * 2 ** (failureCount - 1))),
        });
        errorLogger.error({
            message: 'Próba obsługi PWP nie powiodła się. Zaplanowano ponowienie.',
            operationId: job.operationId,
            failureCount,
            cause: error,
        });
    }
}

async function finish(job: PwpJob, state: OptimaBridgePwpState, message?: string, cause?: unknown): Promise<void> {
    const finished = await repository.updateClaim(job, { state, nextAttemptAt: null, finishedAt: new Date() });
    if (finished.count && message) {
        errorLogger.error({ message, state, operationId: job.operationId, bridgeOperationId: job.bridgeOperationId, cause });
    }
}

function nextAttempt(delayMs: number): Date {
    return new Date(Date.now() + delayMs * (0.8 + Math.random() * 0.4));
}
