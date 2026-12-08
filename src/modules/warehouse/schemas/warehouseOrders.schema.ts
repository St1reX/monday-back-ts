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
    noContainers: requestBooleanSchema.nullable().default(null),
    invertedPacking: requestBooleanSchema.optional().default(false),
    items: z.array(createWarehouseOrderItemSchema).min(1),
}).superRefine((input, context) => {
    if (input.orderType !== warehouseOrderTypes.internal && !input.contractorId) {
        context.addIssue({ code: 'custom', path: ['contractorId'], message: 'Wybierz kontrahenta.' });
    }

    validatePackingMode(input, context);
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
    noContainers: requestBooleanSchema.optional(),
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
    noContainers: requestBooleanSchema.nullable().default(null),
    invertedPacking: requestBooleanSchema.optional().default(false),
    mapping: warehouseOrderImportMappingSchema,
}).superRefine((input, context) => {
    if (input.orderType !== warehouseOrderTypes.internal && !input.contractorId) {
        context.addIssue({ code: 'custom', path: ['contractorId'], message: 'Wybierz kontrahenta.' });
    }
    validatePackingMode(input, context);
});

function validatePackingMode(
    input: { orderType: string; noContainers: boolean | null; invertedPacking: boolean },
    context: z.RefinementCtx,
): void {
    if (input.orderType === warehouseOrderTypes.internal && input.noContainers) {
        context.addIssue({ code: 'custom', path: ['noContainers'], message: 'Tryb bez paczek lub palet dotyczy zamówień zewnętrznych.' });
    }
    if (input.invertedPacking && (input.orderType !== warehouseOrderTypes.bulk || !input.noContainers)) {
        context.addIssue({ code: 'custom', path: ['invertedPacking'], message: 'Inwersja jest dostępna tylko dla zamówień standardowych bez palet.' });
    }
}

export const warehouseOrderImportFormDataSchema = z.preprocess((value) => {
    if (typeof value !== 'string') return value;

    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}, warehouseOrderImportSchema);
