export const orderChatRefreshPages = [
    'order-chat-integration',
    'warehouse-menu',
    'progi-index',
];

export function orderChatSocketPage(departmentSlug: string): string {
    return `${departmentSlug}-orders-menu`;
}
