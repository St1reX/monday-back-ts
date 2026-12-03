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
