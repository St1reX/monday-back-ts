import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { OrderSocketEvent } from '../types/sockets/orders.socket.types.js';
import {
    orderDetailsSocketPage,
    orderSocketPages,
    ordersMenuSocketPage,
} from './orderSocketPages.js';

export function broadcastOrderCreated(orderId: number, actor: SocketActor): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_created', createOrderSocketEvent(orderId, actor));
}

export function broadcastOrderUpdated(orderId: number, actor: SocketActor): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_updated', createOrderSocketEvent(orderId, actor));
}

export function broadcastOrderMetadataUpdated(
    departmentSlug: string,
    orderId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    const event = createOrderSocketEvent(orderId, actor);

    socketClient?.broadcastToPage(
        ordersMenuSocketPage(departmentSlug),
        'orders_order_metadata_updated',
        event,
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_order_metadata_updated',
        event,
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderArchived(orderId: number, actor: SocketActor): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_archived', createOrderSocketEvent(orderId, actor));
}

export function broadcastOrderReadyForWarehouse(orderId: number, actor: SocketActor, sourceClientId?: string): void {
    socketClient?.broadcastToPages(
        orderSocketPages,
        'orders_order_ready_for_warehouse',
        createOrderSocketEvent(orderId, actor),
        { excludeClientId: sourceClientId },
    );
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
