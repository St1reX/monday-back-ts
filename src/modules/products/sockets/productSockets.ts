import { socketClient } from '../../../sockets/socketClientInstance.ts';
import type { SocketActor } from '../../../types/socket.types.ts';
import { orderDetailsSocketPage } from '../../orders/sockets/orderSocketPages.ts';
import type { ProductOrderItemsModifiedSocketEvent, ProductShortagesModifiedSocketEvent } from '../types/sockets/products.socket.types.ts';
import { shortageSocketPage } from '../../shortages/sockets/shortageSocketPages.ts';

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
        const event: ProductOrderItemsModifiedSocketEvent = {
            productId: input.productId,
            itemIds,
            actor: input.actor,
        };

        socketClient?.broadcastToView(
            orderDetailsSocketPage,
            String(orderId),
            'products_product_modified',
            event,
            { excludeClientId: input.options?.sourceClientId },
        );
    });

    groupShortageIds(input.shortages || []).forEach((shortageIds, departmentSlug) => {
        const event: ProductShortagesModifiedSocketEvent = {
            productId: input.productId,
            shortageIds,
            actor: input.actor,
        };

        socketClient?.broadcastToPage(
            shortageSocketPage(departmentSlug),
            'products_product_modified',
            event,
            { excludeClientId: input.options?.sourceClientId },
        );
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
