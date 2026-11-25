import { warehousePackageStatusCodes } from '../../warehouse/constants/warehouse.const.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type {
    WarehousePackageItem,
    WarehousePackageWithDetails,
} from '../repository/package.repository.js';
import type {
    WarehousePackageItemResponse,
    WarehousePackageResponse,
} from '../types/responses/package.response.types.js';

export function toWarehousePackageItemResponse(
    item: WarehousePackageItem,
): WarehousePackageItemResponse {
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
        createdAt: moment(item.createdAt).toISOString(),
        updatedAt: moment(item.updatedAt).toISOString(),
    };
}

export function toWarehousePackageResponse(
    warehousePackage: WarehousePackageWithDetails,
): WarehousePackageResponse {
    const items = warehousePackage.items.map(toWarehousePackageItemResponse);
    const availableItems = (warehousePackage.availableItems || []).map(
        toWarehousePackageItemResponse,
    );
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
        pickedUpByCarrierAt: warehousePackage.pickedUpByCarrierAt?.toISOString().slice(0, 10) ?? null,
        labelPath: warehousePackage.labelPath,
        labelCreatedAt: warehousePackage.labelCreatedAt
            ? moment(warehousePackage.labelCreatedAt).toISOString()
            : null,
        errors: warehousePackage.errors as string[],
        printJobId: warehousePackage.printJobId,
        printedAt: warehousePackage.printedAt
            ? moment(warehousePackage.printedAt).toISOString()
            : null,
        sortOrder: warehousePackage.sortOrder,
        status: toStatusResponse(warehousePackage.workflowStatus),
        ready:
            warehousePackage.workflowStatus.code ===
            warehousePackageStatusCodes.ready,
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
        createdAt: moment(warehousePackage.createdAt).toISOString(),
        updatedAt: moment(warehousePackage.updatedAt).toISOString(),
    };
}
