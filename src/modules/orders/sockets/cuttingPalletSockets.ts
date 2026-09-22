import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { CuttingPalletSocketEvent } from '../types/sockets/cuttingPallets.socket.types.js';
import { orderDetailsSocketPage } from './orderSocketPages.js';

export function broadcastCuttingPalletChanged(
    eventName: 'cutting_pallets_changed',
    orderId: number,
    cuttingPalletId: number,
    actor: SocketActor,
    sourceClientId?: string,
): void {
    const event: CuttingPalletSocketEvent = { orderId, cuttingPalletId, actor };

    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        eventName,
        event,
        { excludeClientId: sourceClientId },
    );
}
