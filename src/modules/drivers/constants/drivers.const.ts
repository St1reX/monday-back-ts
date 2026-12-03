import { statusScopes } from '../../statuses/constants/statuses.const.js';

export const driverTransportStatusScope = statusScopes.driver_transport;
export {
    DriverTransportType as driverTransportTypes,
    DriverTransportSource as driverTransportSources,
} from '@prisma/client';
export const driverTransportStatusCodes = {
    pending: 'pending',
    accepted: 'accepted',
    pickedUp: 'picked_up',
    delivered: 'delivered',
    cancelled: 'cancelled',
} as const;

export const driverTransportSocketEvents = {
    created: 'drivers:transport_created',
    accepted: 'drivers:transport_accepted',
    pickedUp: 'drivers:transport_picked_up',
    delivered: 'drivers:transport_delivered',
    cancelled: 'drivers:transport_cancelled',
    statusChanged: 'drivers:transport_status_changed',
} as const;
