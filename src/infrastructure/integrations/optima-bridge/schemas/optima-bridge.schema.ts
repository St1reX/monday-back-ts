import { OptimaBridgePwpState } from '@prisma/client';
import { z } from 'zod';



export const optimaBridgeQueuedSchema = z.object({
    operationId: z.string().trim().min(1),
    state: z.literal(OptimaBridgePwpState.Queued),
});

export const optimaBridgePwpResultSchema = z.object({
    sku: z.string().min(1),
    requestedQuantity: z.number().finite().nonnegative(),
    availableBefore: z.number().finite(),
    quantityToProduce: z.number().finite().nonnegative(),
    producedQuantity: z.number().finite().nonnegative(),
    outcome: z.enum(['Produced', 'AlreadyAtTarget', 'AlreadyAboveTarget']),
    error: z.json().nullable(),
});

export const optimaBridgeOperationSchema = z.discriminatedUnion('state', [
    z.object({
        state: z.literal(OptimaBridgePwpState.Completed),
        errors: z.array(z.json()),
        pwpResults: z.array(optimaBridgePwpResultSchema),
    }),
    z.object({
        state: z.enum([OptimaBridgePwpState.Queued, OptimaBridgePwpState.Validating, OptimaBridgePwpState.CreatingPwp, OptimaBridgePwpState.Failed, OptimaBridgePwpState.NeedsReconciliation]),
        errors: z.array(z.json()).default([]),
        // The contract does not define result/error shapes for unsuccessful operations.
        pwpResults: z.array(z.json()).optional(),
    }),
]);
