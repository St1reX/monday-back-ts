import type { z } from 'zod';
import type {
    addWarehousePackageItemSchema,
    createWarehousePackageSchema,
    finishWarehousePackageSchema,
    generateWarehousePackageLabelSchema,
    patchWarehousePackageSchema,
} from '../schemas/warehousePackages.schema.js';

export type CreateWarehousePackageRequest = z.infer<typeof createWarehousePackageSchema>;
export type PatchWarehousePackageRequest = z.infer<typeof patchWarehousePackageSchema>;
export type AddWarehousePackageItemRequest = z.infer<typeof addWarehousePackageItemSchema>;
export type FinishWarehousePackageRequest = z.infer<typeof finishWarehousePackageSchema>;
export type GenerateWarehousePackageLabelRequest = z.infer<typeof generateWarehousePackageLabelSchema>;
