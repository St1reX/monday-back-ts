import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type ShortageSocketEvent = SocketChangeEvent & {
    shortageId: number;
};
