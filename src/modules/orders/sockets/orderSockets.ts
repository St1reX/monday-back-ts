import { socketClient } from '../../../sockets/socketClientInstance.js';
import { broadcastDriverTransportCargoChanged } from '../../drivers/sockets/driverTransportCargoSockets.js';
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
    broadcastDriverTransportCargoChanged();

    socketClient?.broadcastToPage(
        ordersMenuSocketPage(departmentSlug),
        'department_orders_changed',
        event,
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'department_orders_changed',
        event,
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderReadyForWarehouse(orderId: number, actor: SocketActor | null, sourceClientId?: string): void {
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'department_orders_changed',
        createOrderSocketEvent(orderId, actor),
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        'orders-pallets',
        String(orderId),
        'department_orders_changed',
        createOrderSocketEvent(orderId, actor),
        { excludeClientId: sourceClientId },
    );
}

function createOrderSocketEvent(orderId: number, actor: SocketActor | null): OrderSocketEvent {
    return { orderId, actor };
}
