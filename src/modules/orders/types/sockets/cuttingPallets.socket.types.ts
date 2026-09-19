import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type CuttingPalletSocketEvent = SocketChangeEvent & {
    orderId: number;
    cuttingPalletId: number;
};
