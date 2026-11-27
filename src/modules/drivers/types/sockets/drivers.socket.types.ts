import type { DriverTransportSource, DriverTransportType } from '@prisma/client';
import type { SocketChangeEvent } from '../../../../types/socket.types.js';
import type { driverTransportSocketEvents } from '../../sockets/driverTransportSocketEvents.js';

export type DriverTransportSocketEventName = typeof driverTransportSocketEvents[keyof typeof driverTransportSocketEvents];

export type DriverTransportSocketEvent = SocketChangeEvent & {
    transportId: number;
    departmentId: number | null;
    source: DriverTransportSource;
    type: DriverTransportType;
    driverId: number | null;
    statusCode: string;
    palletIds: number[];
    orderItemIds: number[];
    shortageIds: number[];
    updatedAt: string;
};
