import { socketClient } from '../../../sockets/socketClientInstance.js';
import { warehousePalletSocketPages } from './warehousePalletSocketPages.js';

export function broadcastWarehousePalletChanged(orderId: number, changedBy: number | null): void {
    socketClient?.broadcastToPages(warehousePalletSocketPages, 'warehouse_pallet_changed', { orderId, changedBy });
}
