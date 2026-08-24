import { z } from 'zod';
import { warehouseCouriers } from '../constants/warehouseCouriers.const.js';

const nullableWeightSchema = z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : value,
    z.coerce.number().positive().nullable(),
);

export const warehousePackageParamsSchema = z.object({
    id: z.coerce.number().int().positive(),
    packageId: z.coerce.number().int().positive(),
});

export const warehousePackageItemParamsSchema = warehousePackageParamsSchema.extend({
    itemId: z.coerce.number().int().positive(),
});

export const warehouseOrderPackagesParamsSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const createWarehousePackageSchema = z.object({
    name: z.string().trim().min(1).optional(),
    weightKg: nullableWeightSchema.optional(),
});

export const patchWarehousePackageSchema = z.object({
    name: z.string().trim().min(1).optional(),
    weightKg: nullableWeightSchema.optional(),
}).refine((input) => Object.keys(input).length > 0, {
    message: 'Podaj dane do zmiany.',
});

export const addWarehousePackageItemSchema = z.object({
    itemId: z.coerce.number().int().positive(),
});

export const finishWarehousePackageSchema = z.object({
    weightKg: nullableWeightSchema.optional(),
});

export const generateWarehousePackageLabelSchema = z.object({
    provider: z.enum([
        warehouseCouriers.gls,
        warehouseCouriers.inpost,
    ]).optional(),
    references: z.string().trim().min(1).optional(),
    glsRequestData: z.record(z.string(), z.unknown()).optional(),
    inpostShipment: z.record(z.string(), z.unknown()).optional(),
});
