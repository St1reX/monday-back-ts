import type { orderSocketEvents } from '../../orders/sockets/ordersSocketEvents.const.js';
import { socketClient } from '../../../sockets/socketClientInstance.js';
import type { SocketActor } from '../../../types/socket.types.js';
import {
    orderDetailsSocketPage,
    ordersMenuSocketPage,
} from '../../orders/sockets/orderSocketPages.js';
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

type WarehouseDepartmentOrdersChangeInput = {
    eventName: typeof orderSocketEvents.ordersChanged;
    warehouseOrderId: number;
    departmentOrders: Array<{ id: number; departmentSlug: string }>;
    actor: SocketActor | null;
    sourceClientId?: string;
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

export function broadcastWarehouseDepartmentOrdersChange(input: WarehouseDepartmentOrdersChangeInput): void {
    const options = { excludeClientId: input.sourceClientId };
    const warehouseEvent: WarehouseSocketEvent = {
        warehouseOrderId: input.warehouseOrderId,
        actor: input.actor,
    };

    socketClient?.broadcastToPage(warehouseOrdersPage, input.eventName, warehouseEvent, options);
    socketClient?.broadcastToView(
        warehouseOrderDetailsPage,
        String(input.warehouseOrderId),
        input.eventName,
        warehouseEvent,
        options,
    );

    input.departmentOrders.forEach(({ id, departmentSlug }) => {
        const departmentEvent: WarehouseSocketEvent = {
            ...warehouseEvent,
            departmentOrderId: id,
        };

        socketClient?.broadcastToPage(
            ordersMenuSocketPage(departmentSlug),
            input.eventName,
            departmentEvent,
            options,
        );
        socketClient?.broadcastToView(
            orderDetailsSocketPage,
            String(id),
            input.eventName,
            departmentEvent,
            options,
        );
    });
}
