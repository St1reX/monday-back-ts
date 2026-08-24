import { socketClient } from '../../../sockets/socketClientInstance.js';
import { orderSocketPages } from './orderSocketPages.js';

export function broadcastOrderItemCreated(orderId: number, itemId: number, createdBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_item_created', { orderId, itemId, createdBy });
}

export function broadcastOrderItemUpdated(orderId: number, itemId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_item_updated', { orderId, itemId, updatedBy });
}

export function broadcastOrderItemDeleted(orderId: number, itemId: number, deletedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_item_deleted', { orderId, itemId, deletedBy });
}
