import type { z } from 'zod';
import type {
    optimaBridgeOperationSchema,
    optimaBridgePwpResultSchema,
    optimaBridgeQueuedSchema,
} from '../schemas/optima-bridge.schema.js';

export type OptimaBridgeQueuedResponse = z.infer<typeof optimaBridgeQueuedSchema>;
export type OptimaBridgePwpResult = z.infer<typeof optimaBridgePwpResultSchema>;
export type OptimaBridgeOperationResponse = z.infer<typeof optimaBridgeOperationSchema>;
