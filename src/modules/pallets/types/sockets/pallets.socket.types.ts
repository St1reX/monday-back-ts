import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type OrderPalletSocketEvent = SocketChangeEvent & {
    orderId: number;
    palletId: number;
};

export type OrderPalletContentsUpdatedSocketEvent = SocketChangeEvent & {
    orderId: number;
    palletIds: number[];
    itemIds: number[];
};
