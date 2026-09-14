import { socketClient } from '../../../sockets/socketClientInstance.ts';
import { orderDetailsSocketPage } from '../../orders/sockets/orderSocketPages.ts';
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
    shortages: ProductShortageReference[];
    updatedBy: number;
    options?: ProductModifiedSocketOptions;
}): void {
    const orderItemsByOrder = groupOrderItemIds(input.orderItems);
    orderItemsByOrder.forEach((itemIds, orderId) => {
        socketClient?.broadcastToView(
            orderDetailsSocketPage,
            String(orderId),
            'products_product_modified',
            { productId: input.productId, itemIds, updatedBy: input.updatedBy },
            { excludeClientId: input.options?.sourceClientId },
        );
    });

    const shortagesByDepartment = groupShortageIds(input.shortages);
    shortagesByDepartment.forEach((shortageIds, departmentSlug) => {
        socketClient?.broadcastToPage(
            shortageSocketPage(departmentSlug),
            'products_product_modified',
            { productId: input.productId, shortageIds, updatedBy: input.updatedBy },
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
