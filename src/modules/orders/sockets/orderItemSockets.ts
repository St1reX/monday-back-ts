import { socketClient } from '../../../sockets/socketClientInstance.js';
import { broadcastDriverTransportCargoChanged } from '../../drivers/sockets/driverTransportCargoSockets.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { OrderItemsSocketEvent } from '../types/sockets/orders.socket.types.js';
import { orderDetailsSocketPage, ordersMenuSocketPage } from './orderSocketPages.js';

type OrderItemSocketOptions = {
    sourceClientId?: string;
};

function broadcastOrderItemChange(
    orderId: number,
    itemIds: number[],
    actor: SocketActor | null,
    options: OrderItemSocketOptions = {},
): void {
    broadcastDriverTransportCargoChanged();
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, itemIds, actor),
        { excludeClientId: options.sourceClientId },
    );
}

export function broadcastOrderItemUpdated(orderId: number, itemId: number, actor: SocketActor, options?: OrderItemSocketOptions): void {
    broadcastOrderItemChange(orderId, [itemId], actor, options);
}

/** Wysyła zmianę pozycji wyłącznie do otwartego widoku danego zamówienia działowego. */
export function broadcastOrderItemsChanged(
    orderId: number,
    itemIds: number[],
    actor: SocketActor | null,
    options?: OrderItemSocketOptions,
): void {
    if (!itemIds.length) return;

    broadcastOrderItemChange(orderId, [...new Set(itemIds)], actor, options);
}

export function broadcastOrderItemCompleted(
    departmentSlug: string,
    orderId: number,
    itemId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    broadcastDriverTransportCargoChanged();
    socketClient?.broadcastToPage(
        ordersMenuSocketPage(departmentSlug),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, [itemId], actor),
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, [itemId], actor),
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        'orders-pallets',
        String(orderId),
        'orders_items_changed',
        createOrderItemSocketEvent(orderId, [itemId], actor),
        { excludeClientId: sourceClientId },
    );
}

function createOrderItemSocketEvent(orderId: number, itemIds: number[], actor: SocketActor | null): OrderItemsSocketEvent {
    return { orderId, itemIds, actor };
}
