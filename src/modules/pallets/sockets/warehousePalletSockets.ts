import { socketClient } from '../../../sockets/socketClientInstance.js';

const warehousePalletSocketPages = [
    'warehouse-menu',
    'warehouse-order-detail',
    'warehouse-pallets',
    'global-widget',
];

export function broadcastWarehousePalletChanged(orderId: number, changedBy: number | null): void {
    socketClient?.broadcastToPages(warehousePalletSocketPages, 'warehouse_pallet_changed', { orderId, changedBy });
}
