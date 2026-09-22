import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { OrderSocketEvent } from '../types/sockets/orders.socket.types.js';
import {
    orderDetailsSocketPage,
    ordersMenuSocketPage,
} from './orderSocketPages.js';

export function broadcastOrderUpdated(
    departmentSlug: string,
    orderId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    const event = createOrderSocketEvent(orderId, actor);

    socketClient?.broadcastToPage(
        ordersMenuSocketPage(departmentSlug),
        'orders_order_updated',
        event,
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_order_updated',
        event,
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderReadyForWarehouse(orderId: number, actor: SocketActor, sourceClientId?: string): void {
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_order_ready_for_warehouse',
        createOrderSocketEvent(orderId, actor),
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        'orders-pallets',
        String(orderId),
        'orders_order_ready_for_warehouse',
        createOrderSocketEvent(orderId, actor),
        { excludeClientId: sourceClientId },
    );
}

function createOrderSocketEvent(orderId: number, actor: SocketActor): OrderSocketEvent {
    return { orderId, actor };
}
