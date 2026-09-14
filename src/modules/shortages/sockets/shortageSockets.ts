import { socketClient } from '../../../sockets/socketClientInstance.js';

type ShortageSocketOptions = {
    sourceClientId?: string;
};

function shortagePages(departmentSlug: string): string[] {
    return [
        `${departmentSlug}-braki`,
        'all-braki',
        'global-widget',
        'laser',
    ];
}

export function broadcastShortageCreated(
    departmentSlug: string,
    shortageId: number,
    createdBy: number | null,
    options: ShortageSocketOptions = {},
): void {
    socketClient?.broadcastToPages(
        shortagePages(departmentSlug),
        'shortages_shortage_created',
        { shortageId, createdBy },
        { excludeClientId: options.sourceClientId },
    );
}

export function broadcastShortageUpdated(
    departmentSlug: string,
    shortageId: number,
    updatedBy: number | null,
    options: ShortageSocketOptions = {},
): void {
    socketClient?.broadcastToPages(
        shortagePages(departmentSlug),
        'shortages_shortage_updated',
        { shortageId, updatedBy },
        { excludeClientId: options.sourceClientId },
    );
}

export function broadcastShortageArchived(
    departmentSlug: string,
    shortageId: number,
    archivedBy: number | null,
    options: ShortageSocketOptions = {},
): void {
    socketClient?.broadcastToPages(
        shortagePages(departmentSlug),
        'shortages_shortage_archived',
        { shortageId, archivedBy },
        { excludeClientId: options.sourceClientId },
    );
}
