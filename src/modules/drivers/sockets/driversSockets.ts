import { palletSocketEvents } from '../../pallets/sockets/palletsSocketEvents.const.js';
import { driverTransportSocketEvents } from './driversSocketEvents.const.js';
import { driverSocketEvents } from './driversSocketEvents.const.js';
import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import { broadcastOrderPalletUpdated } from '../../pallets/sockets/orderPalletSockets.js';
import { broadcastWarehouseChange } from '../../warehouse/sockets/warehouseSockets.js';
import type { DriverTransportSocketData } from '../repository/driverTransports.repository.js';
import type {
    DriverTransportSocketEvent,
    DriverTransportSocketEventName,
} from '../types/sockets/drivers.socket.types.js';

const driversPage = 'drivers';

type DriverTransportChangeInput = {
    eventName: DriverTransportSocketEventName;
    transport: DriverTransportSocketData;
    actor: SocketActor | null;
};

export function broadcastDriverTransportChange(input: DriverTransportChangeInput): void {
    const { eventName, transport, actor } = input;
    const event: DriverTransportSocketEvent = {
        transportId: transport.id,
        departmentId: transport.departmentId,
        source: transport.source,
        type: transport.type,
        driverId: transport.driverId,
        statusCode: transport.workflowStatus.code,
        palletIds: transport.pallets.map((item) => item.palletId),
        orderItemIds: transport.orderItems.map((item) => item.orderItemId),
        shortageIds: transport.shortages.map((item) => item.shortageId),
        updatedAt: transport.updatedAt.toISOString(),
        actor,
    };
    socketClient?.broadcastToPage(driversPage, eventName, event);
    if (
        actor &&
        (eventName === driverTransportSocketEvents.pickedUp ||
            eventName === driverTransportSocketEvents.delivered ||
            eventName === driverTransportSocketEvents.statusChanged)
    ) {
        broadcastPalletStatusChanges(transport, actor);
    }
}

export function broadcastDriverTransportCargoChanged(): void {
    socketClient?.broadcastToPage(driversPage, driverSocketEvents.cargoChanged);
}

export function broadcastDriverTriggersChanged(): void {
    socketClient?.broadcastToPage(driversPage, driverSocketEvents.triggersChanged, {});
}

function broadcastPalletStatusChanges(transport: DriverTransportSocketData, actor: SocketActor): void {
    const warehouseOrders = new Map<number, Set<number>>();
    for (const { palletId, pallet } of transport.pallets) {
        if (pallet.warehouseOrderId === null) {
            for (const { orderId } of pallet.assignments) broadcastOrderPalletUpdated(orderId, palletId, actor);
            continue;
        }
        const departmentOrderIds = warehouseOrders.get(pallet.warehouseOrderId) ?? new Set<number>();
        for (const { orderId } of pallet.assignments) departmentOrderIds.add(orderId);
        warehouseOrders.set(pallet.warehouseOrderId, departmentOrderIds);
    }
    for (const [warehouseOrderId, departmentOrderIds] of warehouseOrders) {
        broadcastWarehouseChange({
            eventName: palletSocketEvents.changed,
            warehouseOrderId,
            departmentOrderIds: [...departmentOrderIds],
            actor,
        });
    }
}
