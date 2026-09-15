const ordersMenuGlobalSocketPage = 'orders-menu';

export const orderSocketPages = [
    'orders',
    ordersMenuGlobalSocketPage,
    'warehouse',
    'warehouse-menu',
];

export const orderDetailsSocketPage = 'orders-details';

export function ordersMenuSocketPage(departmentSlug: string): string {
    return `${departmentSlug}-orders-menu`;
}
