import { PalletType } from '@prisma/client';
import { z } from 'zod';

const nullableNumberSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().nullable(),
);

export const orderPalletIdSchema = z.object({
    orderId: z.coerce.number().int().positive(),
    palletId: z.coerce.number().int().positive(),
});

export const orderPalletsOrderIdSchema = z.object({
    orderId: z.coerce.number().int().positive(),
});

export const orderItemPalletParamsSchema = z.object({
    orderId: z.coerce.number().int().positive(),
    itemId: z.coerce.number().int().positive(),
});

export const warehouseOrderPalletIdSchema = z.object({
    id: z.coerce.number().int().positive(),
    palletId: z.coerce.number().int().positive(),
});

export const warehouseOrderPalletsOrderIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const warehousePalletItemParamsSchema = warehouseOrderPalletIdSchema.extend({
    itemId: z.coerce.number().int().positive(),
});

export const createPalletSchema = z.object({
    name: z.string().trim().min(1),
    type: z.enum([PalletType.EuPaleta, PalletType.Skrzynia]).nullable().optional(),
    weight: nullableNumberSchema.optional(),
    extraWeight: nullableNumberSchema.optional(),
    manualWeightKg: nullableNumberSchema.optional(),
    sortOrder: z.coerce.number().int().nullable().optional(),
});

export const patchPalletSchema = createPalletSchema.partial().refine(
    (input) => Object.keys(input).length > 0,
    { message: 'Brak danych do aktualizacji.' },
);

export const patchPalletStatusSchema = z.object({
    status: z.string().trim().min(1),
});

export const assignOrderItemPalletSchema = z.object({
    palletId: z.coerce.number().int().positive().nullable(),
});

export const addWarehousePalletItemSchema = z.object({
    itemId: z.coerce.number().int().positive(),
});

export const warehousePalletWeightSchema = z.object({
    palletId: z.coerce.number().int().positive().optional(),
    palletName: z.string().trim().min(1).optional(),
    manualWeightKg: z.coerce.number().nonnegative(),
}).refine(
    (input) => Boolean(input.palletId || input.palletName),
    { message: 'Podaj palletId albo palletName.' },
);

export const finalizeWarehousePalletsTransportSchema = z.object({
    pallets: z.array(warehousePalletWeightSchema).min(1),
});

export const finalizeWarehouseNoPalletsTransportSchema = z.object({
    pallets: z.array(z.object({
        manualWeightKg: z.coerce.number().nonnegative(),
    })).min(1),
});
