import type { ProductWithDetails } from '../repository/products.repository.js';
import type { ProductDxfFile, ProductManufacturingFile } from '@prisma/client';
import type {
    ProductAssignmentResponse,
    ProductFileResponse,
    ProductResponse,
} from '../types/products.response.types.js';

export function toProductResponse(product: ProductWithDetails): ProductResponse {
    return {
        id: product.id,
        departmentId: product.departmentId,
        skuCode: product.skuCode,
        model: product.model,
        manualDimensions: product.manualDimensions,
        manufacturing: product.manufacturing,
        heightCm: product.heightCm,
        lengthCm: product.lengthCm,
        widthCm: product.widthCm,
        warehousePosition: product.warehousePosition,
        moq: product.moq,
        minStock: product.minStock,
        maxStock: product.maxStock,
        thumbnailPath: product.thumbnailPath,
        imagePath: product.imagePath,
        weightKg: product.weightKg,
        assignedToId: product.assignedToId,
        isSs: product.isSs,
        department: product.department,
        assignedTo: product.assignedTo,
        stats: product.stats,
        dxfFiles: product.dxfFiles.map((file) => ({
            id: file.id,
            filePath: file.filePath,
            originalName: file.originalName,
            createdAt: file.createdAt.toISOString(),
        })),
        manufacturingFiles: product.manufacturingFiles.map((file) => ({
            id: file.id,
            filePath: file.filePath,
            originalName: file.originalName,
            mimeType: file.mimeType,
            createdAt: file.createdAt.toISOString(),
        })),
        createdAt: product.createdAt.toISOString(),
        updatedAt: product.updatedAt.toISOString(),
    };
}

export function toProductAssignmentResponse(product: ProductWithDetails): ProductAssignmentResponse {
    return {
        productId: product.id,
        assignedTo: product.assignedTo,
    };
}

export function toProductDxfFileResponse(file: ProductDxfFile): ProductFileResponse {
    return {
        id: file.id,
        filePath: file.filePath,
        originalName: file.originalName,
        createdAt: file.createdAt.toISOString(),
    };
}

export function toProductManufacturingFileResponse(file: ProductManufacturingFile): ProductFileResponse {
    return {
        id: file.id,
        filePath: file.filePath,
        originalName: file.originalName,
        mimeType: file.mimeType,
        createdAt: file.createdAt.toISOString(),
    };
}
