import { socketClient } from '../../../sockets/socketClientInstance.js';
import { orderDetailsSocketPage, orderSocketPages } from '../../orders/sockets/orderSocketPages.js';

export function broadcastOrderPalletCreated(orderId: number, palletId: number, createdBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_pallet_created', { orderId, palletId, createdBy });
}

export function broadcastOrderPalletUpdated(orderId: number, palletId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_pallet_updated', { orderId, palletId, updatedBy });
}

export function broadcastOrderPalletDeleted(orderId: number, palletId: number, deletedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_pallet_deleted', { orderId, palletId, deletedBy });
}

export function broadcastOrderItemPalletChanged(
    orderId: number,
    itemId: number,
    updatedBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_item_pallet_changed',
        { orderId, itemId, updatedBy },
        { excludeClientId: sourceClientId },
    );
}
