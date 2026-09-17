import type { UploadedFile } from '../../../../types/upload.types.js';
import type { z } from 'zod';
import type {
    addProductSchema,
    getProductsQuerySchema,
    patchProductSchema,
    setProductAssignmentSchema,
} from '../../schemas/products.schema.js';

export type GetProductsQuery = z.infer<typeof getProductsQuerySchema>;

export type AddProductRequest = z.infer<typeof addProductSchema>;

export type PatchProductRequest = z.infer<typeof patchProductSchema>;

export type AddProductFilesRequest = {
    imagePath?: string | null;
    dxfFiles: UploadedFile[];
    manufacturingFiles: UploadedFile[];
};

export type SetProductAssignmentRequest = z.infer<typeof setProductAssignmentSchema>;
