import { orderDetailsSocketPage, orderSocketPages } from '../../orders/sockets/orderSocketPages.js';

export const orderPalletsSocketPage = 'orders-pallets';

export const orderPalletSocketPages = [
    ...orderSocketPages,
    orderDetailsSocketPage,
    orderPalletsSocketPage,
];
