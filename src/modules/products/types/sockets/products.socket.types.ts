import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type ProductOrderItemsModifiedSocketEvent = SocketChangeEvent & {
    productId: number;
    itemIds: number[];
};

export type ProductShortagesModifiedSocketEvent = SocketChangeEvent & {
    productId: number;
    shortageIds: number[];
};
