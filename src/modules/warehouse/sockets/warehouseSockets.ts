import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { WarehouseSocketEvent } from '../types/sockets/warehouse.socket.types.js';

const warehouseOrdersPage = 'warehouse-orders';
const warehouseOrderDetailsPage = 'warehouse-order-details';
const warehouseOrderContainersPage = 'warehouse-order-containers';
const departmentOrderDetailsPage = 'orders-details';
const departmentOrderPalletsPage = 'orders-pallets';

type WarehouseChangeInput = {
    eventName: string;
    warehouseOrderId: number;
    actor: SocketActor | null;
    sourceClientId?: string;
    palletId?: number;
    packageId?: number;
    departmentOrderIds?: number[];
};

export function broadcastWarehouseChange(input: WarehouseChangeInput): void {
    const event: WarehouseSocketEvent = {
        warehouseOrderId: input.warehouseOrderId,
        palletId: input.palletId,
        packageId: input.packageId,
        actor: input.actor,
    };
    const options = { excludeClientId: input.sourceClientId };

    socketClient?.broadcastToPage(warehouseOrdersPage, input.eventName, event, options);
    socketClient?.broadcastToView(warehouseOrderDetailsPage, String(input.warehouseOrderId), input.eventName, event, options);
    socketClient?.broadcastToView(warehouseOrderContainersPage, String(input.warehouseOrderId), input.eventName, event, options);

    [...new Set(input.departmentOrderIds || [])].forEach((departmentOrderId) => {
        const departmentEvent = { ...event, departmentOrderId };
        socketClient?.broadcastToView(departmentOrderDetailsPage, String(departmentOrderId), input.eventName, departmentEvent, options);
        socketClient?.broadcastToView(departmentOrderPalletsPage, String(departmentOrderId), input.eventName, departmentEvent, options);
    });
}

export function broadcastWarehouseContainersChange(input: WarehouseChangeInput): void {
    const event: WarehouseSocketEvent = {
        warehouseOrderId: input.warehouseOrderId,
        palletId: input.palletId,
        packageId: input.packageId,
        actor: input.actor,
    };

    socketClient?.broadcastToView(
        warehouseOrderContainersPage,
        String(input.warehouseOrderId),
        input.eventName,
        event,
        { excludeClientId: input.sourceClientId },
    );
}
