import { socketClient } from '../../../sockets/socketClientInstance.js';

function shortagePages(departmentSlug: string): string[] {
    return [
        `${departmentSlug}-braki`,
        'all-braki',
        'global-widget',
        'laser',
    ];
}

export function broadcastShortageCreated(departmentSlug: string, shortageId: number, createdBy: number | null): void {
    socketClient?.broadcastToPages(shortagePages(departmentSlug), 'shortages_shortage_created', { shortageId, createdBy });
}

export function broadcastShortageUpdated(departmentSlug: string, shortageId: number, updatedBy: number | null): void {
    socketClient?.broadcastToPages(shortagePages(departmentSlug), 'shortages_shortage_updated', { shortageId, updatedBy });
}

export function broadcastShortageArchived(departmentSlug: string, shortageId: number, archivedBy: number | null): void {
    socketClient?.broadcastToPages(shortagePages(departmentSlug), 'shortages_shortage_archived', { shortageId, archivedBy });
}
