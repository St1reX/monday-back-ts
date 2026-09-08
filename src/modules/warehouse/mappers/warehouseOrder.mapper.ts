import {
    warehouseItemStatusCodes,
    warehouseOrderTypes,
} from '../constants/warehouse.const.js';
import moment from '../../../shared/utils/formatDate.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { WarehouseOrderWithDetails } from '../repository/warehouseOrders.repository.js';
import type {
    WarehouseOrderItemResponse,
    WarehouseOrderResponse,
} from '../types/warehouseOrders.response.types.js';

export function toWarehouseOrderResponse(
    order: WarehouseOrderWithDetails,
    includeItems = false,
): WarehouseOrderResponse {
    const totalQuantity = order.items.reduce(
        (sum, item) => sum + item.quantity,
        0,
    );
    const collectedQuantity = order.items
        .filter(
            (item) =>
                item.workflowStatus.code === warehouseItemStatusCodes.collected,
        )
        .reduce((sum, item) => sum + item.quantity, 0);
    const readyQuantity = order.items
        .filter(
            (item) =>
                item.workflowStatus.code ===
                    warehouseItemStatusCodes.collected ||
                item.workflowStatus.code ===
                    warehouseItemStatusCodes.productionReady,
        )
        .reduce((sum, item) => sum + item.quantity, 0);
    const notCollectedQuantity = order.items
        .filter(
            (item) =>
                item.workflowStatus.code ===
                warehouseItemStatusCodes.notCollected,
        )
        .reduce((sum, item) => sum + item.quantity, 0);

    return {
        id: order.id,
        orderNumber: order.orderNumber,
        publicShareToken: order.publicShareToken,
        company: order.company,
        orderType:
            order.orderType === warehouseOrderTypes.small
                ? warehouseOrderTypes.small
                : warehouseOrderTypes.bulk,
        isSmallOrder: order.orderType === warehouseOrderTypes.small,
        status: toStatusResponse(order.workflowStatus),
        distributedAt: order.distributedAt
            ? moment(order.distributedAt).toISOString()
            : null,
        packingStartedAt: order.packingStartedAt
            ? moment(order.packingStartedAt).toISOString()
            : null,
        readyAt: order.readyAt ? moment(order.readyAt).toISOString() : null,
        archivedAt: order.archivedAt
            ? moment(order.archivedAt).toISOString()
            : null,
        dateTo: order.dateTo ? moment(order.dateTo).toISOString() : null,
        noPallets: order.noPallets,
        invertedPacking: order.invertedPacking,
        createdBy: order.createdBy,
        creatorName: order.creator?.username || null,
        counts: {
            itemCount: order.items.length,
            totalQuantity,
            collectedQuantity,
            readyQuantity,
            notCollectedQuantity,
            palletsCount: order._count.pallets,
            packagesCount: order._count.packages,
            departmentOrdersCount: order._count.departmentOrders,
        },
        ...(includeItems
            ? { items: order.items.map(toWarehouseOrderItemResponse) }
            : {}),
        createdAt: moment(order.createdAt).toISOString(),
        updatedAt: moment(order.updatedAt).toISOString(),
    };
}

export function toWarehouseOrderItemResponse(
    item: WarehouseOrderWithDetails['items'][number],
): WarehouseOrderItemResponse {
    return {
        id: item.id,
        warehouseOrderId: item.warehouseOrderId,
        productId: item.productId,
        product: item.product,
        palletId: item.palletId,
        pallet: item.pallet,
        packageId: item.packageId,
        package: item.package,
        status: toStatusResponse(item.workflowStatus),
        errorReason: item.errorReason,
        quantity: item.quantity,
        sortOrder: item.sortOrder,
        createdAt: moment(item.createdAt).toISOString(),
        updatedAt: moment(item.updatedAt).toISOString(),
    };
}
