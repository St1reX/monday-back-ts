import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import type { OrderItemWithDetails } from '../repository/orderItems.repository.js';
import type { OrderItemResponse } from '../types/responses/orderItems.response.types.js';

export function toOrderItemResponse(
    item: OrderItemWithDetails,
): OrderItemResponse {
    return {
        id: item.id,
        orderId: item.orderId,
        productId: item.productId,
        product: item.product,
        assignedToId: item.assignedToId,
        assignedTo: item.assignedTo,
        palletId: item.palletId,
        laserId: item.laserId,
        laser: item.laser,
        sourceWarehouseOrderItemId: item.sourceWarehouseOrderItemId,
        status: item.workflowStatus
            ? toStatusResponse(item.workflowStatus)
            : null,
        laserStatus: toStatusResponse(item.laserWorkflowStatus),
        quantity: item.quantity,
        notes: item.notes,
        sortOrder: item.sortOrder,
        cutAt: item.cutAt ? moment(item.cutAt).toISOString() : null,
        finishedAt: item.finishedAt
            ? moment(item.finishedAt).toISOString()
            : null,
        finishedBy: item.finishedBy,
        createdAt: moment(item.createdAt).toISOString(),
        updatedAt: moment(item.updatedAt).toISOString(),
    };
}
