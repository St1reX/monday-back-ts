import { PalletType } from '@prisma/client';
import { z } from 'zod';
import { palletStatusCodes } from '../constants/pallets.const.js';
import {
    nonEmptyPatchSchema,
    nonEmptyStringSchema,
    expectedUpdatedAtSchema,
    idParamSchema,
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

export const warehouseOrderPalletsOrderIdSchema = idParamSchema;

export const warehousePalletItemParamsSchema = warehouseOrderPalletIdSchema.extend({
    itemId: positiveIntSchema,
});

export const warehousePalletAssignmentParamsSchema = warehouseOrderPalletIdSchema.extend({
    departmentOrderId: positiveIntSchema,
});

export const assignWarehousePalletSchema = z.object({
    departmentOrderId: positiveIntSchema,
});

const palletDataSchema = z.object({
    type: z.enum([PalletType.EuPaleta, PalletType.Skrzynia]),
    weight: nullableNumberSchema.optional(),
    extraWeight: nullableNumberSchema.optional(),
    manualWeightKg: nullableNumberSchema.optional(),
    sortOrder: nullableIntSchema.optional(),
}).strict();

export const createOrderPalletSchema = palletDataSchema.extend({
    ownerUserId: positiveIntSchema,
}).strict();

export const createPalletSchema = palletDataSchema;

export const patchPalletSchema = nonEmptyPatchSchema(palletDataSchema);

export const patchWarehousePalletSchema = nonEmptyPatchSchema(palletDataSchema.extend({
    status: nonEmptyStringSchema,
}));

export const patchPalletStatusSchema = z.object({
    status: z.literal(palletStatusCodes.waitingForDriverPickup),
});

export const assignOrderItemPalletSchema = z.object({
    palletId: positiveIntSchema.nullable(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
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
    palletId: positiveIntSchema,
    manualWeightKg: nonNegativeNumberSchema,
}).strict();

export const finalizeWarehousePalletsTransportSchema = z.object({
    pallets: z.array(warehousePalletWeightSchema).min(1),
});

export const finalizeWarehouseNoPalletsTransportSchema = z.object({
    pallets: z.array(z.object({
        manualWeightKg: nonNegativeNumberSchema,
    })).min(1),
});
