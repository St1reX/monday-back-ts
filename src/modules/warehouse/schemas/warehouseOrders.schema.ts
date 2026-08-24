import { z } from 'zod';
import { warehouseOrderTypes } from '../constants/warehouse.const.js';

const requestBooleanSchema = z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;

    return value;
}, z.boolean());

const optionalDateSchema = z.preprocess((value) => {
    if (!value) return null;

    return new Date(String(value));
}, z.date().nullable().optional());

export const warehouseOrderIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const getWarehouseOrdersQuerySchema = z.object({
    status: z.string().trim().min(1).optional(),
    isArchived: requestBooleanSchema.optional().default(false),
});

export const createWarehouseOrderItemSchema = z.object({
    productId: z.coerce.number().int().positive().optional(),
    skuCode: z.string().trim().min(1).optional(),
    quantity: z.coerce.number().int().positive(),
}).refine(
    (input) => Boolean(input.productId || input.skuCode),
    { message: 'Podaj productId albo skuCode.' },
);

export const createWarehouseOrderSchema = z.object({
    orderNumber: z.string().trim().min(1).optional(),
    company: z.string().trim().min(1),
    orderType: z.enum([warehouseOrderTypes.bulk, warehouseOrderTypes.small]).default(warehouseOrderTypes.bulk),
    dateTo: optionalDateSchema,
    noPallets: requestBooleanSchema.optional().default(false),
    invertedPacking: requestBooleanSchema.optional().default(false),
    items: z.array(createWarehouseOrderItemSchema).min(1),
});

export const patchWarehouseOrderStatusSchema = z.object({
    status: z.string().trim().min(1),
});
