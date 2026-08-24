import { PalletType } from '@prisma/client';
import { z } from 'zod';

function emptyToNull(value: unknown): unknown {
    return value === '' ? null : value;
}

const nullableNumberSchema = z.preprocess(
    emptyToNull,
    z.coerce.number().nullable().optional(),
);

export const orderPalletIdSchema = z.object({
    orderId: z.coerce.number().int().positive(),
    palletId: z.coerce.number().int().positive(),
});

export const orderPalletsOrderIdSchema = z.object({
    orderId: z.coerce.number().int().positive(),
});

export const setOrderItemPalletSchema = z.object({
    orderId: z.coerce.number().int().positive(),
    itemId: z.coerce.number().int().positive(),
});

export const createOrderPalletSchema = z.object({
    name: z.string().trim().min(1),
    type: z.enum([PalletType.EuPaleta, PalletType.Skrzynia]).nullable().optional(),
    weight: nullableNumberSchema,
    extraWeight: nullableNumberSchema,
    manualWeightKg: nullableNumberSchema,
    sortOrder: z.coerce.number().int().nullable().optional(),
});

export const patchOrderPalletSchema = createOrderPalletSchema.partial().refine(
    (input) => Object.keys(input).length > 0,
    { message: 'Brak danych do aktualizacji.' },
);

export const patchOrderPalletStatusSchema = z.object({
    status: z.string().trim().min(1),
});

export const assignOrderItemPalletSchema = z.object({
    palletId: z.coerce.number().int().positive().nullable(),
});
