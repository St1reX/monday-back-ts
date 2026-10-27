import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import {
    getPalletConstructionWeight,
    palletItemSourceTypes,
    palletStatusCodes,
    type PalletItemSourceType,
} from '../constants/pallets.const.js';
import type {
    PalletOrderItem,
    PalletWarehouseItem,
    PalletWithDetails,
} from '../repository/pallets.repository.js';
import type {
    PalletAssignmentResponse,
    PalletItemResponse,
    PalletResponse,
} from '../types/responses/pallets.response.types.js';

export function toPalletItemResponse(
    item: PalletOrderItem | PalletWarehouseItem,
    sourceType: PalletItemSourceType,
): PalletItemResponse {
    const weightKg = item.product?.weightKg ?? null;

    return {
        id: item.id,
        sourceType,
        orderId: 'orderId' in item ? item.orderId : null,
        warehouseOrderId:
            'warehouseOrderId' in item ? item.warehouseOrderId : null,
        sourceWarehouseOrderItemId:
            'sourceWarehouseOrderItemId' in item ? item.sourceWarehouseOrderItemId : null,
        department: 'order' in item ? item.order.department : null,
        productId: item.productId,
        skuCode: item.product?.skuCode ?? null,
        model: item.product?.model ?? null,
        quantity: item.quantity,
        weightKg,
        totalWeightKg: (weightKg ?? 0) * item.quantity,
        status: item.workflowStatus
            ? toStatusResponse(item.workflowStatus)
            : null,
        sortOrder: item.sortOrder,
        createdAt: moment(item.createdAt).toISOString(),
        updatedAt: moment(item.updatedAt).toISOString(),
    };
}

function toPalletAssignmentResponse(
    assignment: PalletWithDetails['assignments'][number],
): PalletAssignmentResponse {
    return {
        orderId: assignment.orderId,
        assignedAt: moment(assignment.assignedAt).toISOString(),
        assignedBy: assignment.assignedBy,
    };
}

export function toPalletResponse(pallet: PalletWithDetails): PalletResponse {
    const orderItems = pallet.items.map((item) =>
        toPalletItemResponse(item, palletItemSourceTypes.order),
    );
    const warehouseItems = pallet.warehouseItems.map((item) =>
        toPalletItemResponse(item, palletItemSourceTypes.warehouse),
    );
    const items = [...warehouseItems, ...orderItems];
    const availableItems = (pallet.availableItems || []).map((item) =>
        'warehouseOrderId' in item
            ? toPalletItemResponse(item, palletItemSourceTypes.warehouse)
            : toPalletItemResponse(item, palletItemSourceTypes.order),
    );
    const productsWeightKg = items.reduce(
        (sum, item) => sum + item.totalWeightKg,
        0,
    );
    const manualWeightKg = pallet.manualWeightKg;
    const totalWeightKg =
        manualWeightKg ??
        productsWeightKg + getPalletConstructionWeight(pallet.type) + (pallet.extraWeight ?? 0);

    return {
        id: pallet.id,
        warehouseOrderId: pallet.warehouseOrderId,
        ownerDepartmentId: pallet.ownerDepartmentId,
        name: pallet.name,
        type: pallet.type,
        weight: pallet.weight,
        extraWeight: pallet.extraWeight,
        manualWeightKg,
        ready: pallet.ready,
        locked: pallet.workflowStatus.code !== palletStatusCodes.inProgress,
        status: toStatusResponse(pallet.workflowStatus),
        readyForTransportAt: pallet.readyForTransportAt
            ? moment(pallet.readyForTransportAt).toISOString()
            : null,
        pickedUpAt: pallet.pickedUpAt
            ? moment(pallet.pickedUpAt).toISOString()
            : null,
        deliveredAt: pallet.deliveredAt
            ? moment(pallet.deliveredAt).toISOString()
            : null,
        finishedAt: pallet.finishedAt
            ? moment(pallet.finishedAt).toISOString()
            : null,
        sortOrder: pallet.sortOrder,
        ownerUser: pallet.ownerUser,
        pickedUpBy: pallet.pickedUpBy,
        deliveredBy: pallet.deliveredBy,
        assignments: pallet.assignments.map(toPalletAssignmentResponse),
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
    };
}
