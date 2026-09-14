import { socketClient } from '../../../sockets/socketClientInstance.js';
import { ordersMenuSocketPage } from './orderSocketPages.js';
import { orderDetailsSocketPage } from './orderSocketPages.js';

type OrderItemSocketOptions = {
    sourceClientId?: string;
};

function broadcastOrderItemChange(
    eventName: string,
    orderId: number,
    itemId: number,
    updatedBy: number,
    options: OrderItemSocketOptions = {},
): void {
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        eventName,
        { orderId, itemId, updatedBy },
        { excludeClientId: options.sourceClientId },
    );
}

export function broadcastOrderItemCreated(
    orderId: number,
    itemId: number,
    createdBy: number,
    options?: OrderItemSocketOptions,
): void {
    broadcastOrderItemChange('orders_item_created', orderId, itemId, createdBy, options);
}

export function broadcastOrderItemUpdated(
    orderId: number,
    itemId: number,
    updatedBy: number,
    options?: OrderItemSocketOptions,
): void {
    broadcastOrderItemChange('orders_item_updated', orderId, itemId, updatedBy, options);
}

export function broadcastOrderItemDeleted(
    orderId: number,
    itemId: number,
    deletedBy: number,
    options?: OrderItemSocketOptions,
): void {
    broadcastOrderItemChange('orders_item_deleted', orderId, itemId, deletedBy, options);
}

export function broadcastOrderItemCompleted(
    departmentSlug: string,
    orderId: number,
    itemId: number,
    completedBy: number,
): void {
    socketClient?.broadcastToPage(ordersMenuSocketPage(departmentSlug), 'orders_item_completed', {
        orderId,
        itemId,
        completedBy,
    });
}
