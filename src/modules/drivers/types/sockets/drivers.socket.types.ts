import type { DriverTransportSource } from '@prisma/client';
import type { SocketChangeEvent } from '../../../../types/socket.types.js';
import type { driverTransportSocketEvents } from '../../sockets/driverTransportSocketEvents.js';

export type DriverTransportSocketEventName = typeof driverTransportSocketEvents[keyof typeof driverTransportSocketEvents];

export type DriverTransportSocketEvent = SocketChangeEvent & {
    transportId: number;
    departmentId: number | null;
    source: DriverTransportSource;
    driverId: number | null;
    statusCode: string;
    palletIds: number[];
    updatedAt: string;
};
