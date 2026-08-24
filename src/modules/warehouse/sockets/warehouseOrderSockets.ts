import { socketClient } from '../../../sockets/socketClientInstance.js';

const warehouseOrderSocketPages = [
    'warehouse-menu',
    'warehouse-order-detail',
    'warehouse-pallets',
    'warehouse-packages',
    'global-widget',
];

export function broadcastWarehouseOrderCreated(orderId: number, createdBy: number | null): void {
    socketClient?.broadcastToPages(warehouseOrderSocketPages, 'warehouse_order_created', { orderId, createdBy });
}

export function broadcastWarehouseOrderUpdated(orderId: number, updatedBy: number | null): void {
    socketClient?.broadcastToPages(warehouseOrderSocketPages, 'warehouse_order_updated', { orderId, updatedBy });
}

export function broadcastWarehouseOrderArchived(orderId: number, archivedBy: number | null): void {
    socketClient?.broadcastToPages(warehouseOrderSocketPages, 'warehouse_order_archived', { orderId, archivedBy });
}

export function broadcastWarehouseOrderRestored(orderId: number, restoredBy: number | null): void {
    socketClient?.broadcastToPages(warehouseOrderSocketPages, 'warehouse_order_restored', { orderId, restoredBy });
}
