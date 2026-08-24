import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nullableDateSchema,
    positiveIntSchema,
    requestBooleanSchema,
} from '../../../shared/schemas/common.schema.js';
import { warehouseOrderTypes } from '../constants/warehouse.const.js';

export const warehouseOrderIdSchema = z.object({
    id: positiveIntSchema,
});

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
    company: nonEmptyStringSchema,
    orderType: z.enum([warehouseOrderTypes.bulk, warehouseOrderTypes.small]).default(warehouseOrderTypes.bulk),
    dateTo: nullableDateSchema.optional(),
    noPallets: requestBooleanSchema.optional().default(false),
    invertedPacking: requestBooleanSchema.optional().default(false),
    items: z.array(createWarehouseOrderItemSchema).min(1),
});

export const patchWarehouseOrderStatusSchema = z.object({
    status: nonEmptyStringSchema,
});
