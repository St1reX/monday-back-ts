import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { OrderItemSocketEvent } from '../types/sockets/orders.socket.types.js';
import { orderDetailsSocketPage, ordersMenuSocketPage } from './orderSocketPages.js';

type OrderItemSocketOptions = {
    sourceClientId?: string;
};

function broadcastOrderItemChange(
    eventName: string,
    orderId: number,
    itemId: number,
    actor: SocketActor,
    options: OrderItemSocketOptions = {},
): void {
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        eventName,
        createOrderItemSocketEvent(orderId, itemId, actor),
        { excludeClientId: options.sourceClientId },
    );
}

export function broadcastOrderItemCreated(orderId: number, itemId: number, actor: SocketActor, options?: OrderItemSocketOptions): void {
    broadcastOrderItemChange('orders_item_created', orderId, itemId, actor, options);
}

export function broadcastOrderItemUpdated(orderId: number, itemId: number, actor: SocketActor, options?: OrderItemSocketOptions): void {
    broadcastOrderItemChange('orders_item_updated', orderId, itemId, actor, options);
}

export function broadcastOrderItemDeleted(orderId: number, itemId: number, actor: SocketActor, options?: OrderItemSocketOptions): void {
    broadcastOrderItemChange('orders_item_deleted', orderId, itemId, actor, options);
}

export function broadcastOrderItemCompleted(
    departmentSlug: string,
    orderId: number,
    itemId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPage(
        ordersMenuSocketPage(departmentSlug),
        'orders_item_completed',
        createOrderItemSocketEvent(orderId, itemId, actor),
        { excludeClientId: sourceClientId },
    );
}

function createOrderItemSocketEvent(orderId: number, itemId: number, actor: SocketActor): OrderItemSocketEvent {
    return { orderId, itemId, actor };
}
