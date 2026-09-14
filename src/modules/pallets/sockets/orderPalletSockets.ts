import { socketClient } from '../../../sockets/socketClientInstance.js';
import { orderPalletSocketPages } from './orderPalletSocketPages.js';

export function broadcastOrderPalletCreated(
    orderId: number,
    palletId: number,
    createdBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPages(
        orderPalletSocketPages,
        'pallets_pallet_created',
        { orderId, palletId, createdBy },
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderPalletUpdated(
    orderId: number,
    palletId: number,
    updatedBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPages(
        orderPalletSocketPages,
        'pallets_pallet_updated',
        { orderId, palletId, updatedBy },
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderPalletDeleted(
    orderId: number,
    palletId: number,
    deletedBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPages(
        orderPalletSocketPages,
        'pallets_pallet_deleted',
        { orderId, palletId, deletedBy },
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderPalletReady(
    orderId: number,
    palletId: number,
    readyBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPages(
        orderPalletSocketPages,
        'pallets_pallet_ready',
        { orderId, palletId, readyBy },
        { excludeClientId: sourceClientId },
    );
}

export function broadcastOrderPalletContentsUpdated(
    orderId: number,
    palletIds: number[],
    itemIds: number[],
    updatedBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPages(orderPalletSocketPages, 'pallets_pallet_contents_updated', {
        orderId,
        palletIds: [...new Set(palletIds.filter((palletId) => palletId > 0))],
        itemIds: [...new Set(itemIds.filter((itemId) => itemId > 0))],
        updatedBy,
    }, { excludeClientId: sourceClientId });
}
