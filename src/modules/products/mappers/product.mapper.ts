import type { ProductWithDetails } from '../repository/products.repository.js';
import type { ProductAssignmentResponse, ProductResponse } from '../types/products.response.types.js';

export function toProductResponse(product: ProductWithDetails): ProductResponse {
    return {
        id: product.id,
        departmentId: product.departmentId,
        skuCode: product.skuCode,
        model: product.model,
        manualDimensions: product.manualDimensions,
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
