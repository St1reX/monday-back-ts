import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { OrderItemsSocketEvent } from '../types/sockets/orders.socket.types.js';
import { orderDetailsSocketPage, ordersMenuSocketPage } from './orderSocketPages.js';

type OrderItemSocketOptions = {
    sourceClientId?: string;
};

function broadcastOrderItemChange(
    orderId: number,
    itemId: number,
    actor: SocketActor,
    options: OrderItemSocketOptions = {},
): void {
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, itemId, actor),
        { excludeClientId: options.sourceClientId },
    );
}

export function broadcastOrderItemUpdated(orderId: number, itemId: number, actor: SocketActor, options?: OrderItemSocketOptions): void {
    broadcastOrderItemChange(orderId, itemId, actor, options);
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
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, itemId, actor),
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, itemId, actor),
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        'orders-pallets',
        String(orderId),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, itemId, actor),
        { excludeClientId: sourceClientId },
    );
}

function createOrderItemSocketEvent(orderId: number, itemId: number, actor: SocketActor): OrderItemsSocketEvent {
    return { orderId, itemIds: [itemId], actor };
}
