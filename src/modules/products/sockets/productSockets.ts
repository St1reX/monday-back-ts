import { orderSocketEvents } from '../../orders/sockets/ordersSocketEvents.const.js';
import { shortageSocketEvents } from '../../shortages/sockets/shortagesSocketEvents.const.js';
import { socketClient } from '../../../sockets/socketClientInstance.ts';
import type { SocketActor } from '../../../types/socket.types.ts';
import { orderDetailsSocketPage } from '../../orders/sockets/orderSocketPages.ts';
import { shortageSocketPage } from '../../shortages/sockets/shortageSocketPages.ts';
import type { OrderItemsSocketEvent } from '../../orders/types/sockets/orders.socket.types.ts';
import type { ShortageSocketEvent } from '../../shortages/types/sockets/shortages.socket.types.ts';

type ProductModifiedSocketOptions = {
    sourceClientId?: string;
};

type ProductOrderItemReference = {
    orderId: number;
    itemId: number;
};

type ProductShortageReference = {
    departmentSlug: string;
    shortageId: number;
};

export function broadcastProductModified(input: {
    productId: number;
    orderItems: ProductOrderItemReference[];
    shortages?: ProductShortageReference[];
    actor: SocketActor;
    options?: ProductModifiedSocketOptions;
}): void {
    groupOrderItemIds(input.orderItems).forEach((itemIds, orderId) => {
        const event: OrderItemsSocketEvent = {
            orderId,
            itemIds,
            actor: input.actor,
        };

        socketClient?.broadcastToView(
            orderDetailsSocketPage,
            String(orderId),
            orderSocketEvents.itemsChanged,
            event,
            { excludeClientId: input.options?.sourceClientId },
        );
    });

    groupShortageIds(input.shortages || []).forEach((shortageIds, departmentSlug) => {
        shortageIds.forEach((shortageId) => {
            const event: ShortageSocketEvent = { shortageId, actor: input.actor };
            socketClient?.broadcastToPage(
                shortageSocketPage(departmentSlug),
                shortageSocketEvents.changed,
                event,
                { excludeClientId: input.options?.sourceClientId },
            );
        });
    });
}

function groupOrderItemIds(orderItems: ProductOrderItemReference[]): Map<number, number[]> {
    return orderItems.reduce((grouped, orderItem) => {
        const itemIds = grouped.get(orderItem.orderId) ?? [];
        itemIds.push(orderItem.itemId);
        grouped.set(orderItem.orderId, itemIds);
        return grouped;
    }, new Map<number, number[]>());
}

function groupShortageIds(shortages: ProductShortageReference[]): Map<string, number[]> {
    return shortages.reduce((grouped, shortage) => {
        const shortageIds = grouped.get(shortage.departmentSlug) ?? [];
        shortageIds.push(shortage.shortageId);
        grouped.set(shortage.departmentSlug, shortageIds);
        return grouped;
    }, new Map<string, number[]>());
}
