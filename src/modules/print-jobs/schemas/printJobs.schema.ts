import { z } from 'zod';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';
import { printJobStatusCodes, printSizes } from '../constants/printJobs.const.js';

export const printClientIdSchema = z.object({
    clientId: positiveIntSchema,
});

export const printJobIdSchema = z.object({
    jobId: positiveIntSchema,
});

export const listPrintJobsQuerySchema = z.object({
    source: z.enum(['department', 'warehouse']).default('department'),
    departmentId: positiveIntSchema.optional(),
    warehouseId: positiveIntSchema.optional(),
    clientId: positiveIntSchema.optional(),
    page: positiveIntSchema.default(1),
    pageSize: z.coerce.number().int().refine((value) => [25, 50, 100].includes(value)).default(25),
});

export const createPrintClientSchema = z.object({
    departmentId: positiveIntSchema.optional(),
    warehouseId: positiveIntSchema.optional(),
    name: nonEmptyStringSchema.optional(),
}).refine(
    (input) => Boolean(input.departmentId) !== Boolean(input.warehouseId),
    'Klient druku musi być przypisany do działu albo magazynu.',
);

export const createPrintJobSchema = z.object({
    departmentId: positiveIntSchema.optional(),
    warehouseId: positiveIntSchema.optional(),
    printClientId: positiveIntSchema,
    skuCode: nonEmptyStringSchema.nullable().optional(),
    quantity: positiveIntSchema.optional(),
    productName: nonEmptyStringSchema.nullable().optional(),
    filePath: nonEmptyStringSchema.nullable().optional(),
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
}).refine(
    (input) => Boolean(input.departmentId) !== Boolean(input.warehouseId),
    'Zadanie druku musi być przypisane do działu albo magazynu.',
);

export const patchPrintJobStatusSchema = z.object({
    status: z.enum([
        printJobStatusCodes.pending,
        printJobStatusCodes.claimed,
        printJobStatusCodes.completed,
        printJobStatusCodes.failed,
    ]),
});
