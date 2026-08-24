import { socketClient } from '../../../sockets/socketClientInstance.js';
import { orderSocketPages } from './orderSocketPages.js';

export function broadcastOrderCreated(orderId: number, createdBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_created', { orderId, createdBy });
}

export function broadcastOrderUpdated(orderId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_updated', { orderId, updatedBy });
}

export function broadcastOrderArchived(orderId: number, archivedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_archived', { orderId, archivedBy });
}

export function broadcastOrderReadyForWarehouse(orderId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_ready_for_warehouse', { orderId, updatedBy });
}
