import { socketClient } from '../../../sockets/socketClientInstance.js';

const warehousePackageSocketPages = [
    'warehouse-menu',
    'warehouse-order-detail',
    'warehouse-packages',
    'global-widget',
];

export function broadcastWarehousePackageChanged(orderId: number, changedBy: number | null): void {
    socketClient?.broadcastToPages(warehousePackageSocketPages, 'warehouse_package_changed', { orderId, changedBy });
}

export function broadcastWarehousePackageLabelChanged(orderId: number, changedBy: number | null): void {
    socketClient?.broadcastToPages(warehousePackageSocketPages, 'warehouse_package_label_changed', { orderId, changedBy });
}
