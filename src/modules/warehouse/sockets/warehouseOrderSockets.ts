import { socketClient } from '../../../sockets/socketClientInstance.js';
import { warehouseOrderSocketPages } from './warehouseSocketPages.js';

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
