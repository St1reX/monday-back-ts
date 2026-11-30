import type { DriverTransportSource, DriverTransportType } from '@prisma/client';
import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type DriverTransportSocketEventName =
    | 'drivers:transport_created'
    | 'drivers:transport_accepted'
    | 'drivers:transport_picked_up'
    | 'drivers:transport_delivered'
    | 'drivers:transport_cancelled'
    | 'drivers:transport_status_changed';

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
