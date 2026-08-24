import { z } from 'zod';
import { printJobStatusCodes, printSizes } from '../constants/printJobs.const.js';

export const printClientIdSchema = z.object({
    clientId: z.coerce.number().int().positive(),
});

export const printJobIdSchema = z.object({
    jobId: z.coerce.number().int().positive(),
});

export const listPrintJobsQuerySchema = z.object({
    departmentId: z.coerce.number().int().positive().optional(),
    clientId: z.coerce.number().int().positive().optional(),
});

export const createPrintClientSchema = z.object({
    departmentId: z.coerce.number().int().positive(),
    name: z.string().trim().min(1).optional(),
});

export const createPrintJobSchema = z.object({
    departmentId: z.coerce.number().int().positive(),
    printClientId: z.coerce.number().int().positive(),
    skuCode: z.string().trim().min(1).nullable().optional(),
    quantity: z.coerce.number().int().positive().optional(),
    productName: z.string().trim().min(1).nullable().optional(),
    filePath: z.string().trim().min(1).nullable().optional(),
    isColor: z.union([
        z.boolean(),
        z.coerce.number().int(),
        z.string().trim(),
    ]).optional().transform((value) =>
        value === true || value === 1 || value === '1' || value === 'true',
    ),
    printSize: z.enum([
        printSizes.small,
        printSizes.medium,
        printSizes.large,
    ]).optional().default(printSizes.medium),
});

export const patchPrintJobStatusSchema = z.object({
    status: z.enum([
        printJobStatusCodes.pending,
        printJobStatusCodes.claimed,
        printJobStatusCodes.completed,
        printJobStatusCodes.failed,
    ]),
});
