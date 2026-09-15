import { socketClient } from '../../../sockets/socketClientInstance.js';
import {
    orderDetailsSocketPage,
    orderSocketPages,
    ordersMenuSocketPage,
} from './orderSocketPages.js';

export function broadcastOrderCreated(orderId: number, createdBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_created', { orderId, createdBy });
}

export function broadcastOrderUpdated(orderId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_updated', { orderId, updatedBy });
}

export function broadcastOrderMetadataUpdated(
    departmentSlug: string,
    orderId: number,
    updatedBy: number,
    sourceClientId?: string,
): void {
    socketClient?.broadcastToPage(
        ordersMenuSocketPage(departmentSlug),
        'orders_order_metadata_updated',
        { orderId, updatedBy },
        { excludeClientId: sourceClientId },
    );
    socketClient?.broadcastToView(
        orderDetailsSocketPage,
        String(orderId),
        'orders_order_metadata_updated',
        { orderId, updatedBy },
    );
}

export function broadcastOrderArchived(orderId: number, archivedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_archived', { orderId, archivedBy });
}

export function broadcastOrderReadyForWarehouse(orderId: number, updatedBy: number): void {
    socketClient?.broadcastToPages(orderSocketPages, 'orders_order_ready_for_warehouse', { orderId, updatedBy });
}
