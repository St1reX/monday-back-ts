import {
    warehouseItemStatusCodes,
    warehousePackageStatusCodes,
    warehouseOrderTypes,
} from '../constants/warehouse.const.js';
import moment from '../../../shared/utils/date/formatDate.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { WarehouseOrderWithDetails } from '../repository/warehouseOrders.repository.js';
import type {
    WarehouseOrderItemResponse,
    WarehouseOrderResponse,
} from '../types/responses/warehouseOrders.response.types.js';

function toDepartmentProgress(
    order: WarehouseOrderWithDetails,
) {
    return order.departmentOrders.map((departmentOrder) => {
        const totalQuantity = departmentOrder.items.reduce(
            (sum, item) => sum + item.quantity,
            0,
        );
        const completedQuantity = departmentOrder.items
            .filter((item) => {
                return item.sourceWarehouseOrderItem?.workflowStatus.code ===
                    warehouseItemStatusCodes.productionReady;
            })
            .reduce((sum, item) => sum + item.quantity, 0);

        return {
            orderId: departmentOrder.id,
            orderName: departmentOrder.name,
            department: departmentOrder.department,
            status: departmentOrder.workflowStatus
                ? toStatusResponse(departmentOrder.workflowStatus)
                : null,
            isReadyForWarehouse: Boolean(departmentOrder.workflowStatus?.isTerminal),
            itemCount: departmentOrder.items.length,
            totalQuantity,
            completedQuantity,
        };
    });
}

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
        contractorId: order.contractorId,
        company: order.contractor?.name ?? null,
        orderType: order.orderType,
        isSmallOrder: order.orderType === warehouseOrderTypes.small,
        isInternalOrder: order.orderType === warehouseOrderTypes.internal,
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
        noContainers: order.noContainers,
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
        allDepartmentOrdersReady:
            order.departmentOrders.length > 0
                ? order.departmentOrders.every((departmentOrder) =>
                    Boolean(departmentOrder.workflowStatus?.isTerminal),
                )
                : order.items.length > 0 && order.items.every(
                    (item) => item.workflowStatus.code === warehouseItemStatusCodes.collected,
                ),
        departmentProgress: toDepartmentProgress(order),
        palletProgress: {
            total: order.pallets.length,
            ready: order.pallets.filter((pallet) => pallet.ready).length,
        },
        packageProgress: {
            total: order.packages.length,
            ready: order.packages.filter(
                (warehousePackage) =>
                    warehousePackage.workflowStatus.code ===
                    warehousePackageStatusCodes.ready,
            ).length,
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
    const departmentOrder = item.departmentOrderItems[0]?.order;
    const departmentPallets = item.departmentOrderItems
        .map((departmentOrderItem) => departmentOrderItem.pallet)
        .filter((pallet): pallet is NonNullable<typeof pallet> => Boolean(pallet));

    return {
        id: item.id,
        warehouseOrderId: item.warehouseOrderId,
        productId: item.productId,
        product: item.product,
        palletId: item.palletId,
        pallet: item.pallet,
        departmentPallets,
        packageId: item.packageId,
        package: item.package,
        status: toStatusResponse(item.workflowStatus),
        errorReason: item.errorReason,
        departmentOrder: departmentOrder
            ? {
                id: departmentOrder.id,
                name: departmentOrder.name,
                departmentName: departmentOrder.department.name,
                itemCount: departmentOrder._count.items,
            }
            : null,
        quantity: item.quantity,
        sortOrder: item.sortOrder,
        createdAt: moment(item.createdAt).toISOString(),
        updatedAt: moment(item.updatedAt).toISOString(),
    };
}
