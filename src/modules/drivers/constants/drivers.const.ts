export const driverTransportStatusScope = 'driver_transport';
export const driverTransportTypes = ['container', 'cut_parts', 'finished_shortages', 'custom'] as const;
export const driverTransportStatusCodes = {
    pending: 'pending',
    accepted: 'accepted',
    pickedUp: 'picked_up',
    delivered: 'delivered',
    cancelled: 'cancelled',
} as const;
