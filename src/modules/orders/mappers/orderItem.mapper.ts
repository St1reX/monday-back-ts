import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type { OrderItemWithDetails } from '../repository/orderItems.repository.js';
import type { OrderItemResponse } from '../types/orderItems.response.types.js';

export function toOrderItemResponse(item: OrderItemWithDetails): OrderItemResponse {
    return {
        id: item.id,
        orderId: item.orderId,
        productId: item.productId,
        product: item.product,
        palletId: item.palletId,
        laserId: item.laserId,
        laser: item.laser,
        sourceWarehouseOrderItemId: item.sourceWarehouseOrderItemId,
        status: item.workflowStatus ? toStatusResponse(item.workflowStatus) : null,
        laserStatus: toStatusResponse(item.laserWorkflowStatus),
        quantity: item.quantity,
        notes: item.notes,
        sortOrder: item.sortOrder,
        cutAt: item.cutAt?.toISOString() || null,
        finishedAt: item.finishedAt?.toISOString() || null,
        finishedBy: item.finishedBy,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
    };
}
