import {
    publicWarehouseItemReadiness,
    warehouseItemStatusCodes,
    warehouseOrderTypes,
    warehousePackageStatusCodes,
} from '../constants/warehouse.const.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { getPalletTotalWeightKg } from '../../pallets/utils/palletWeight.js';
import type { PublicWarehouseOrder } from '../repository/warehousePublic.repository.js';
import type { PublicWarehouseOrderResponse } from '../types/responses/warehousePublic.response.types.js';

export function toPublicWarehouseOrderResponse(
    order: PublicWarehouseOrder,
): PublicWarehouseOrderResponse {
    const publicPackages = order.noContainers ? [] : order.packages;
    const readyItems = order.items.filter(
        (item) =>
            item.workflowStatus.code === warehouseItemStatusCodes.collected ||
            item.workflowStatus.code ===
                warehouseItemStatusCodes.productionReady,
    );

    return {
        orderNumber: order.orderNumber,
        company: order.contractor?.name ?? null,
        orderType: order.orderType,
        isSmallOrder: order.orderType === warehouseOrderTypes.small,
        isInternalOrder: order.orderType === warehouseOrderTypes.internal,
        noContainers: order.noContainers ?? false,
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
            readyPalletCount: order.pallets.filter((pallet) => pallet.ready).length,
            packageCount: publicPackages.length,
            readyPackageCount: publicPackages.filter(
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
            packageName: order.noContainers ? null : item.package?.name ?? null,
        })),
        pallets: order.pallets.map((pallet) => ({
            name: pallet.name,
            status: pallet.workflowStatus.code,
            statusLabel: pallet.workflowStatus.label,
            ready: pallet.ready,
            totalWeightKg: getPalletTotalWeightKg(
                pallet,
                [...pallet.warehouseItems, ...pallet.items].reduce(
                    (sum, item) =>
                        sum + (item.product.weightKg ?? 0) * item.quantity,
                    0,
                ),
            ),
        })),
        packages: publicPackages.map((warehousePackage) => ({
            name: warehousePackage.name,
            status: warehousePackage.workflowStatus.code,
            statusLabel: warehousePackage.workflowStatus.label,
            ready:
                warehousePackage.workflowStatus.code ===
                warehousePackageStatusCodes.ready,
            trackingNumber: warehousePackage.trackingNumber,
            labelProvider: warehousePackage.labelProvider,
            hasLabel: Boolean(warehousePackage.labelPath),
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
