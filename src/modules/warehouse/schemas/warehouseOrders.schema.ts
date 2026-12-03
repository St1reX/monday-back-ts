import { z } from 'zod';

import {
    nonEmptyStringSchema,
    nonNegativeIntSchema,
    idParamSchema,
    positiveIntSchema,
    requestBooleanSchema,
} from '../../../shared/schemas/common.schema.js';
import { warehouseOrderTypes, warehouseItemStatusCodes } from '../constants/warehouse.const.js';
import { contractorCouriers } from '../../contractors/constants/contractorCouriers.const.js';

export const warehouseOrderIdSchema = idParamSchema;

export const getWarehouseOrdersQuerySchema = z.object({
    status: nonEmptyStringSchema.optional(),
    isArchived: requestBooleanSchema.optional().default(false),
});

export const createWarehouseOrderItemSchema = z.object({
    productId: positiveIntSchema.optional(),
    skuCode: nonEmptyStringSchema.optional(),
    quantity: positiveIntSchema,
}).refine(
    (input) => Boolean(input.productId || input.skuCode),
    { message: 'Podaj productId albo skuCode.' },
);

export const createWarehouseOrderSchema = z.object({
    orderNumber: nonEmptyStringSchema.optional(),
    contractorId: positiveIntSchema.optional(),
    orderType: z.enum([warehouseOrderTypes.bulk, warehouseOrderTypes.small, warehouseOrderTypes.internal]).default(warehouseOrderTypes.bulk),
    dateTo: z.coerce.date(),
    noPallets: requestBooleanSchema.optional().default(false),
    invertedPacking: requestBooleanSchema.optional().default(false),
    items: z.array(createWarehouseOrderItemSchema).min(1),
}).superRefine((input, context) => {
    if (input.orderType !== warehouseOrderTypes.internal && !input.contractorId) {
        context.addIssue({ code: 'custom', path: ['contractorId'], message: 'Wybierz kontrahenta.' });
    }

    if (input.orderType === warehouseOrderTypes.internal && (input.noPallets || input.invertedPacking)) {
        context.addIssue({
            code: 'custom',
            path: ['noPallets'],
            message: 'Zamówienie wewnętrzne nie korzysta z palet ani trybu bez palet.',
        });
    }
});

export const mergeWarehouseOrdersSchema = z.object({
    sourceOrderId: positiveIntSchema,
});

export const addWarehouseOrderItemSchema = z.object({
    productId: positiveIntSchema,
    quantity: positiveIntSchema,
    statusCode: z.enum([warehouseItemStatusCodes.notCollected, warehouseItemStatusCodes.collected, warehouseItemStatusCodes.inProduction, warehouseItemStatusCodes.productionReady]),
    palletId: positiveIntSchema.optional(),
    packageId: positiveIntSchema.optional(),
});

export const startWarehouseCollectionSchema = z.object({
    createSession: requestBooleanSchema.optional().default(true),
    noPallets: requestBooleanSchema.optional(),
    invertedPacking: requestBooleanSchema.optional(),
});

export const finishWarehouseCollectionSchema = z.object({
    force: requestBooleanSchema.optional().default(false),
});

const transportPalletSchema = z.object({
    palletId: positiveIntSchema.optional(),
    manualWeightKg: z.number().nonnegative(),
}).strict();

const transportPackageSchema = z.object({
    packageId: positiveIntSchema,
    manualWeightKg: z.number().positive(),
    provider: z.enum([contractorCouriers.gls, contractorCouriers.inpost]).optional(),
    references: nonEmptyStringSchema.optional(),
});

export const markWarehouseOrderReadyForTransportSchema = z.object({
    pallets: z.array(transportPalletSchema).default([]),
    packages: z.array(transportPackageSchema).default([]),
    printClientId: positiveIntSchema.optional(),
});

export const warehouseOrderImportMappingSchema = z.object({
    sheetIndex: nonNegativeIntSchema,
    dataStartRow: nonNegativeIntSchema,
    skuColumn: nonNegativeIntSchema,
    quantityColumn: nonNegativeIntSchema,
    departmentColumn: nonNegativeIntSchema.nullable(),
    modelColumn: nonNegativeIntSchema.nullable(),
});

export const warehouseOrderImportSchema = z.object({
    contractorId: positiveIntSchema.optional(),
    orderType: z.enum([warehouseOrderTypes.bulk, warehouseOrderTypes.small, warehouseOrderTypes.internal]),
    dateTo: z.string().date(),
    noPallets: requestBooleanSchema.optional().default(false),
    invertedPacking: requestBooleanSchema.optional().default(false),
    mapping: warehouseOrderImportMappingSchema,
}).superRefine((input, context) => {
    if (input.orderType !== warehouseOrderTypes.internal && !input.contractorId) {
        context.addIssue({ code: 'custom', path: ['contractorId'], message: 'Wybierz kontrahenta.' });
    }
});

export const warehouseOrderImportFormDataSchema = z.preprocess((value) => {
    if (typeof value !== 'string') return value;

    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}, warehouseOrderImportSchema);
