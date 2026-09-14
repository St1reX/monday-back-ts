import { socketClient } from '../../../sockets/socketClientInstance.js';
import { warehousePackageSocketPages } from './warehouseSocketPages.js';

export function broadcastWarehousePackageChanged(orderId: number, changedBy: number | null): void {
    socketClient?.broadcastToPages(warehousePackageSocketPages, 'warehouse_package_changed', { orderId, changedBy });
}

export function broadcastWarehousePackageLabelChanged(orderId: number, changedBy: number | null): void {
    socketClient?.broadcastToPages(warehousePackageSocketPages, 'warehouse_package_label_changed', { orderId, changedBy });
}
