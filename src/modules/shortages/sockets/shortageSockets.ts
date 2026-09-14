import { socketClient } from '../../../sockets/socketClientInstance.js';
import { shortageSocketPage } from './shortageSocketPages.js';

type ShortageSocketOptions = {
    sourceClientId?: string;
};

export function broadcastShortageCreated(
    departmentSlug: string,
    shortageId: number,
    createdBy: number | null,
    options: ShortageSocketOptions = {},
): void {
    socketClient?.broadcastToPage(
        shortageSocketPage(departmentSlug),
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
    socketClient?.broadcastToPage(
        shortageSocketPage(departmentSlug),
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
    socketClient?.broadcastToPage(
        shortageSocketPage(departmentSlug),
        'shortages_shortage_archived',
        { shortageId, archivedBy },
        { excludeClientId: options.sourceClientId },
    );
}
