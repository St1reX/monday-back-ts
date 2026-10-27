import {
    publicWarehouseItemReadiness,
    warehouseItemStatusCodes,
    warehouseOrderTypes,
    warehousePackageStatusCodes,
} from '../constants/warehouse.const.js';
import moment from '../../../shared/utils/date/formatDate.js';
import {
    getPalletConstructionWeight,
    palletStatusCodes,
} from '../../pallets/constants/pallets.const.js';
import type { PublicWarehouseOrder } from '../repository/warehousePublic.repository.js';
import type { PublicWarehouseOrderResponse } from '../types/responses/warehousePublic.response.types.js';

export function toPublicWarehouseOrderResponse(
    order: PublicWarehouseOrder,
): PublicWarehouseOrderResponse {
    const readyItems = order.items.filter(
        (item) =>
            item.workflowStatus.code === warehouseItemStatusCodes.collected ||
            item.workflowStatus.code ===
                warehouseItemStatusCodes.productionReady,
    );

    return {
        orderNumber: order.orderNumber,
        company: order.company,
        orderType: order.orderType,
        isSmallOrder: order.orderType === warehouseOrderTypes.small,
        isInternalOrder: order.orderType === warehouseOrderTypes.internal,
        noPallets: order.noPallets,
        status: order.workflowStatus.code,
        statusLabel: order.workflowStatus.label,
        dateTo: order.dateTo ? moment(order.dateTo).toISOString() : null,
        readyAt: order.readyAt ? moment(order.readyAt).toISOString() : null,
        updatedAt: moment(order.updatedAt).toISOString(),
        counts: {
            totalQuantity: order.items.reduce(
                (sum, item) => sum + item.quantity,
                0,
            ),
            readyQuantity: readyItems.reduce(
                (sum, item) => sum + item.quantity,
                0,
            ),
            itemCount: order.items.length,
        },
        summary: {
            palletCount: order.pallets.length,
            readyPalletCount: order.pallets.filter(
                (pallet) =>
                    pallet.workflowStatus.code ===
                    palletStatusCodes.deliveredByDriver,
            ).length,
            packageCount: order.packages.length,
            readyPackageCount: order.packages.filter(
                (warehousePackage) =>
                    warehousePackage.workflowStatus.code ===
                    warehousePackageStatusCodes.ready,
            ).length,
        },
        items: order.items.map((item) => ({
            skuCode: item.product.skuCode,
            model: item.product.model,
            warehousePosition: item.product.warehousePosition,
            departmentName: item.product.department.name,
            quantity: item.quantity,
            readiness: readyItems.includes(item)
                ? publicWarehouseItemReadiness.ready
                : publicWarehouseItemReadiness.production,
            palletName: item.pallet?.name ?? null,
            packageName: item.package?.name ?? null,
        })),
        pallets: order.pallets.map((pallet) => ({
            name: pallet.name,
            status: pallet.workflowStatus.code,
            statusLabel: pallet.workflowStatus.label,
            ready:
                pallet.workflowStatus.code ===
                palletStatusCodes.deliveredByDriver,
            totalWeightKg:
                pallet.manualWeightKg ??
                [...pallet.warehouseItems, ...pallet.items].reduce(
                    (sum, item) =>
                        sum + (item.product.weightKg ?? 0) * item.quantity,
                    0,
                ) + getPalletConstructionWeight(pallet.type) + (pallet.extraWeight ?? 0),
        })),
        packages: order.packages.map((warehousePackage) => ({
            name: warehousePackage.name,
            status: warehousePackage.workflowStatus.code,
            statusLabel: warehousePackage.workflowStatus.label,
            ready:
                warehousePackage.workflowStatus.code ===
                warehousePackageStatusCodes.ready,
            trackingNumber: warehousePackage.trackingNumber,
            totalWeightKg:
                warehousePackage.weightKg ??
                warehousePackage.items.reduce(
                    (sum, item) =>
                        sum + (item.product.weightKg ?? 0) * item.quantity,
                    0,
                ),
        })),
    };
}
