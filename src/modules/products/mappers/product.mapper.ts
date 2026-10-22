import type { ProductWithDetails } from '../repository/products.repository.js';
import moment from '../../../shared/utils/formatDate.js';
import type {
    ContainerResponse,
    ProductAssignmentResponse,
    ProductFileResponse,
    ProductResponse,
    ProductProductionElementResponse,
} from '../types/responses/products.response.types.js';
import type { ContainerWithProductCount } from '../repository/products.repository.js';

export function toProductResponse(
    product: ProductWithDetails,
): ProductResponse {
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
        currentStock: product.currentStock,
        minStock: product.minStock,
        maxStock: product.maxStock,
        thumbnailPath: product.thumbnailPath,
        imagePath: product.imagePath,
        weightKg: product.weightKg,
        assignedToId: product.assignedToId,
        department: product.department,
        assignedTo: product.assignedTo,
        stats: product.stats,
        dxfFiles: product.dxfFiles.map(toProductFileResponse),
        manufacturingFiles: product.manufacturingFiles.map(
            toProductFileResponse,
        ),
        containers: product.containers.map((productContainer) => ({
            containerId: productContainer.containerId,
            name: productContainer.container.name,
            quantity: productContainer.quantity,
        })),
        productionElements: product.productionElements.map(toProductProductionElementResponse),
        createdAt: moment(product.createdAt).toISOString(),
        updatedAt: moment(product.updatedAt).toISOString(),
    };
}

export function toProductProductionElementResponse(element: {
    id: number;
    name: string;
    warehousePosition: string | null;
    currentStock: number | null;
    quantityPerProduct: number;
    dxfFilePath: string | null;
    dxfOriginalName: string | null;
}): ProductProductionElementResponse {
    return {
        id: element.id,
        name: element.name,
        warehousePosition: element.warehousePosition,
        currentStock: element.currentStock,
        quantityPerProduct: element.quantityPerProduct,
        dxfFilePath: element.dxfFilePath,
        dxfOriginalName: element.dxfOriginalName,
    };
}

export function toProductAssignmentResponse(
    product: ProductWithDetails,
): ProductAssignmentResponse {
    return {
        productId: product.id,
        assignedTo: product.assignedTo,
    };
}

export function toContainerResponse(container: ContainerWithProductCount): ContainerResponse {
    return {
        id: container.id,
        name: container.name,
        productsCount: container._count.products,
        createdAt: moment(container.createdAt).toISOString(),
        updatedAt: moment(container.updatedAt).toISOString(),
    };
}

export function toProductFileResponse(file: {
    id: number;
    filePath: string;
    originalName: string | null;
    mimeType?: string | null;
    createdAt: Date;
}): ProductFileResponse {
    return {
        id: file.id,
        filePath: file.filePath,
        originalName: file.originalName,
        mimeType: file.mimeType,
        createdAt: moment(file.createdAt).toISOString(),
    };
}
