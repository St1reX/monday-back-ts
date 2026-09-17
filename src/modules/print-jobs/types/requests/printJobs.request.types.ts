import type { z } from 'zod';
import type {
    createPrintClientSchema,
    createPrintJobSchema,
    listPrintJobsQuerySchema,
    patchPrintJobStatusSchema,
} from '../../schemas/printJobs.schema.js';

export type ListPrintJobsQuery = z.infer<typeof listPrintJobsQuerySchema>;

export type CreatePrintClientRequest = z.infer<typeof createPrintClientSchema>;

export type CreatePrintJobRequest = z.infer<typeof createPrintJobSchema>;

export type PatchPrintJobStatusRequest = z.infer<typeof patchPrintJobStatusSchema>;
