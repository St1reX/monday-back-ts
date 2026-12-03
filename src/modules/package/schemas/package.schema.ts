import { z } from 'zod';

import {
    nonEmptyStringSchema,
    idParamSchema,
    nonEmptyPatchSchema,
    nullablePositiveNumberSchema,
    positiveIntSchema,
} from '../../../shared/schemas/common.schema.js';
import { contractorCouriers } from '../../contractors/constants/contractorCouriers.const.js';

export const warehousePackageParamsSchema = z.object({
    id: positiveIntSchema,
    packageId: positiveIntSchema,
});

export const warehousePackageItemParamsSchema = warehousePackageParamsSchema.extend({
    itemId: positiveIntSchema,
});

export const warehouseOrderPackagesParamsSchema = idParamSchema;

export const createWarehousePackageSchema = z.object({
    name: nonEmptyStringSchema.optional(),
    weightKg: nullablePositiveNumberSchema.optional(),
});

export const patchWarehousePackageSchema = nonEmptyPatchSchema(z.object({
    name: nonEmptyStringSchema.optional(),
    weightKg: nullablePositiveNumberSchema.optional(),
}), 'Podaj dane do zmiany.');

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
        contractorCouriers.gls,
        contractorCouriers.inpost,
    ]).optional(),
    references: nonEmptyStringSchema.optional(),
});
