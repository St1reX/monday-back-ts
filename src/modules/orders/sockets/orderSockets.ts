import { socketClient } from '../../../sockets/socketClientInstance.js';

const orderSocketPages = [
    'orders',
    'orders-menu',
    'warehouse',
    'warehouse-menu',
];

export function broadcastOrderCreated(orderId: number, createdBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_created', { orderId, createdBy });
}

export function broadcastOrderUpdated(orderId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_updated', { orderId, updatedBy });
}

export function broadcastOrderArchived(orderId: number, archivedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_archived', { orderId, archivedBy });
}
