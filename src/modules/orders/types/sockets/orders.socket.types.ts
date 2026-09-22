import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type OrderSocketEvent = SocketChangeEvent & {
    orderId: number;
};

export type OrderItemsSocketEvent = OrderSocketEvent & {
    itemIds: number[];
};
