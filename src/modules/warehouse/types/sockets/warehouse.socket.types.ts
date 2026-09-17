import type { SocketChangeEvent } from '../../../../types/socket.types.js';

export type WarehouseSocketEvent = SocketChangeEvent & {
    warehouseOrderId: number;
    palletId?: number;
    packageId?: number;
    departmentOrderId?: number;
};
