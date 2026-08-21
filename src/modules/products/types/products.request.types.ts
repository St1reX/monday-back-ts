import type { UploadedFile } from '../../../types/upload.types.js';

export type GetProductsQuery = {
    departmentId?: number;
    departmentSlug?: string;
    search?: string;
};

export type AddProductRequest = {
    departmentId: number;
    skuCode: string;
    model: string;
    manualDimensions?: string | null;
    manufacturing?: string | null;
    heightCm?: number | null;
    lengthCm?: number | null;
    widthCm?: number | null;
    warehousePosition?: string | null;
    moq?: number | null;
    minStock?: number | null;
    maxStock?: number | null;
    thumbnailPath?: string | null;
    imagePath?: string | null;
    weightKg?: number | null;
    assignedToId?: number | null;
};

export type PatchProductRequest = Partial<AddProductRequest>;

export type AddProductFilesRequest = {
    imagePath?: string | null;
    dxfFiles: UploadedFile[];
    manufacturingFiles: UploadedFile[];
};

export type SetProductAssignmentRequest = {
    assignedToId: number | null;
};
