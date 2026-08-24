import { warehousePackageStatusCodes } from '../constants/warehouse.const.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { WarehousePackageItem, WarehousePackageWithDetails } from '../repository/warehousePackages.repository.js';
import type {
    WarehousePackageItemResponse,
    WarehousePackageResponse,
} from '../types/warehousePackages.response.types.js';

function toIsoString(date: Date | null): string | null {
    return date ? date.toISOString() : null;
}

export function toWarehousePackageItemResponse(item: WarehousePackageItem): WarehousePackageItemResponse {
    return {
        id: item.id,
        warehouseOrderId: item.warehouseOrderId,
        productId: item.productId,
        product: item.product,
        palletId: item.palletId,
        packageId: item.packageId,
        status: toStatusResponse(item.workflowStatus),
        errorReason: item.errorReason,
        quantity: item.quantity,
        sortOrder: item.sortOrder,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
    };
}

export function toWarehousePackageResponse(warehousePackage: WarehousePackageWithDetails): WarehousePackageResponse {
    const items = warehousePackage.items.map(toWarehousePackageItemResponse);
    const availableItems = (warehousePackage.availableItems || []).map(toWarehousePackageItemResponse);
    const productsWeightKg = warehousePackage.items.reduce((sum, item) => {
        const weight = item.product.weightKg || 0;

        return sum + weight * item.quantity;
    }, 0);
    const manualWeightKg = warehousePackage.weightKg;
    const totalWeightKg = manualWeightKg ?? productsWeightKg;

    return {
        id: warehousePackage.id,
        warehouseOrderId: warehousePackage.warehouseOrderId,
        name: warehousePackage.name,
        weightKg: totalWeightKg,
        manualWeightKg,
        labelProvider: warehousePackage.labelProvider,
        shipmentId: warehousePackage.shipmentId,
        trackingNumber: warehousePackage.trackingNumber,
        labelPath: warehousePackage.labelPath,
        labelCreatedAt: toIsoString(warehousePackage.labelCreatedAt),
        printJobId: warehousePackage.printJobId,
        printedAt: toIsoString(warehousePackage.printedAt),
        sortOrder: warehousePackage.sortOrder,
        status: toStatusResponse(warehousePackage.workflowStatus),
        ready: warehousePackage.workflowStatus.code === warehousePackageStatusCodes.ready,
        items,
        availableItems,
        summary: {
            itemCount: items.length,
            quantity: items.reduce((sum, item) => sum + item.quantity, 0),
            productsWeightKg,
            manualWeightKg,
            totalWeightKg,
            isManualWeight: manualWeightKg !== null,
        },
        createdAt: warehousePackage.createdAt.toISOString(),
        updatedAt: warehousePackage.updatedAt.toISOString(),
    };
}
