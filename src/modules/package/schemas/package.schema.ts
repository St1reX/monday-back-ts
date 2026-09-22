import { z } from 'zod';
import {
    nonEmptyStringSchema,
    nullablePositiveNumberSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';
import { warehouseCouriers } from '../constants/packageCouriers.const.js';

export const warehousePackageParamsSchema = z.object({
    id: positiveIntSchema,
    packageId: positiveIntSchema,
});

export const warehousePackageItemParamsSchema = warehousePackageParamsSchema.extend({
    itemId: positiveIntSchema,
});

export const warehouseOrderPackagesParamsSchema = z.object({
    id: positiveIntSchema,
});

export const createWarehousePackageSchema = z.object({
    name: nonEmptyStringSchema.optional(),
    weightKg: nullablePositiveNumberSchema.optional(),
});

export const patchWarehousePackageSchema = z.object({
    name: nonEmptyStringSchema.optional(),
    weightKg: nullablePositiveNumberSchema.optional(),
}).refine((input) => Object.keys(input).length > 0, {
    message: 'Podaj dane do zmiany.',
});

export const addWarehousePackageItemSchema = z.object({
    itemId: positiveIntSchema,
});

export const finishWarehousePackageSchema = z.object({
    weightKg: nullablePositiveNumberSchema.optional(),
});

export const printWarehousePackageLabelSchema = z.object({
    printClientId: positiveIntSchema,
});

export const generateWarehousePackageLabelSchema = z.object({
    provider: z.enum([
        warehouseCouriers.gls,
        warehouseCouriers.inpost,
    ]).optional(),
    references: nonEmptyStringSchema.optional(),
    glsRequestData: z.record(z.string(), z.unknown()).optional(),
    inpostShipment: z.record(z.string(), z.unknown()).optional(),
});
