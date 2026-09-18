import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type {
    OrderPalletContentsUpdatedSocketEvent,
    OrderPalletSocketEvent,
} from '../types/sockets/pallets.socket.types.js';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';
import { orderPalletSocketPages } from './orderPalletSocketPages.js';

export function broadcastOrderPalletCreated(orderId: number, palletId: number, actor: SocketActor, sourceClientId?: string): void {
    broadcastOrderPalletChange('pallets_pallet_created', orderId, palletId, actor, sourceClientId);
}

export function broadcastOrderPalletUpdated(orderId: number, palletId: number, actor: SocketActor, sourceClientId?: string): void {
    broadcastOrderPalletChange('pallets_pallet_updated', orderId, palletId, actor, sourceClientId);
}

export function broadcastOrderPalletDeleted(orderId: number, palletId: number, actor: SocketActor, sourceClientId?: string): void {
    broadcastOrderPalletChange('pallets_pallet_deleted', orderId, palletId, actor, sourceClientId);
}

export function broadcastOrderPalletReady(orderId: number, palletId: number, actor: SocketActor, sourceClientId?: string): void {
    broadcastOrderPalletChange('pallets_pallet_ready', orderId, palletId, actor, sourceClientId);
}

export function broadcastOrderPalletContentsUpdated(
    orderId: number,
    palletIds: number[],
    itemIds: number[],
    actor: SocketActor,
    sourceClientId?: string,
): void {
    const event: OrderPalletContentsUpdatedSocketEvent = {
        orderId,
        palletIds: [...new Set(palletIds.filter((palletId) => palletId > 0))],
        itemIds: [...new Set(itemIds.filter((itemId) => itemId > 0))],
        actor,
    };

    socketClient?.broadcastToPages(
        orderPalletSocketPages,
        'pallets_pallet_contents_updated',
        event,
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderPalletWarehouseChange(
    warehouseOrderId: number | null,
    eventName: string,
    orderId: number,
    palletId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    if (!warehouseOrderId) return;

    broadcastWarehouseChange({
        eventName,
        warehouseOrderId,
        palletId,
        actor,
        sourceClientId,
        departmentOrderIds: [orderId],
    });
}

function broadcastOrderPalletChange(
    eventName: string,
    orderId: number,
    palletId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    const event: OrderPalletSocketEvent = { orderId, palletId, actor };

    socketClient?.broadcastToPages(orderPalletSocketPages, eventName, event, { excludeClientId: sourceClientId });
}
