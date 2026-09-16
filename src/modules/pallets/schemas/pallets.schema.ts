import { PalletType } from '@prisma/client';
import { z } from 'zod';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    nonNegativeNumberSchema,
    nullableIntSchema,
    nullableNumberSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';

export const orderPalletIdSchema = z.object({
    orderId: positiveIntSchema,
    palletId: positiveIntSchema,
});

export const orderPalletsOrderIdSchema = z.object({
    orderId: positiveIntSchema,
});

export const orderItemPalletParamsSchema = z.object({
    orderId: positiveIntSchema,
    itemId: positiveIntSchema,
});

export const warehouseOrderPalletIdSchema = z.object({
    id: positiveIntSchema,
    palletId: positiveIntSchema,
});

export const warehouseOrderPalletsOrderIdSchema = z.object({
    id: positiveIntSchema,
});

export const warehousePalletItemParamsSchema = warehouseOrderPalletIdSchema.extend({
    itemId: positiveIntSchema,
});

export const warehousePalletAssignmentParamsSchema = warehouseOrderPalletIdSchema.extend({
    departmentOrderId: positiveIntSchema,
});

export const assignWarehousePalletSchema = z.object({
    departmentOrderId: positiveIntSchema,
});

export const createPalletSchema = z.object({
    name: nonEmptyStringSchema,
    type: z.enum([PalletType.EuPaleta, PalletType.Skrzynia]).nullable().optional(),
    weight: nullableNumberSchema.optional(),
    extraWeight: nullableNumberSchema.optional(),
    manualWeightKg: nullableNumberSchema.optional(),
    sortOrder: nullableIntSchema.optional(),
});

export const patchPalletSchema = nonEmptyPatchSchema(createPalletSchema);

export const patchPalletStatusSchema = z.object({
    status: nonEmptyStringSchema,
});

export const assignOrderItemPalletSchema = z.object({
    palletId: positiveIntSchema.nullable(),
    expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
});

export const assignOrderPalletItemsSchema = z.object({
    itemIds: z.array(positiveIntSchema),
});

export const importOrderPalletSchema = z.object({
    palletId: positiveIntSchema,
});

export const addWarehousePalletItemSchema = z.object({
    itemId: positiveIntSchema,
});

export const warehousePalletWeightSchema = z.object({
    palletId: positiveIntSchema.optional(),
    palletName: nonEmptyStringSchema.optional(),
    manualWeightKg: nonNegativeNumberSchema,
}).refine(
    (input) => Boolean(input.palletId || input.palletName),
    { message: 'Podaj palletId albo palletName.' },
);

export const finalizeWarehousePalletsTransportSchema = z.object({
    pallets: z.array(warehousePalletWeightSchema).min(1),
});

export const finalizeWarehouseNoPalletsTransportSchema = z.object({
    pallets: z.array(z.object({
        manualWeightKg: nonNegativeNumberSchema,
    })).min(1),
});
