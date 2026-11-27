import { socketClient } from '../../../sockets/socketClientInstance.js';
import { broadcastDriverTransportCargoChanged } from '../../drivers/sockets/driverTransportCargoSockets.js';
import type { SocketActor } from '../../../types/socket.types.js';
import type { ShortageSocketEvent } from '../types/sockets/shortages.socket.types.js';
import { shortageSocketPage } from './shortageSocketPages.js';

type ShortageSocketOptions = {
    sourceClientId?: string;
};

export function broadcastShortageCreated(
    departmentSlug: string,
    shortageId: number,
    actor: SocketActor | null,
    options: ShortageSocketOptions = {},
): void {
    broadcastShortageChange('shortages_changed', departmentSlug, shortageId, actor, options);
}

export function broadcastShortageUpdated(
    departmentSlug: string,
    shortageId: number,
    actor: SocketActor | null,
    options: ShortageSocketOptions = {},
): void {
    broadcastShortageChange('shortages_changed', departmentSlug, shortageId, actor, options);
}

export function broadcastShortageArchived(
    departmentSlug: string,
    shortageId: number,
    actor: SocketActor | null,
    options: ShortageSocketOptions = {},
): void {
    broadcastShortageChange('shortages_changed', departmentSlug, shortageId, actor, options);
}

function broadcastShortageChange(
    eventName: string,
    departmentSlug: string,
    shortageId: number,
    actor: SocketActor | null,
    options: ShortageSocketOptions,
): void {
    const event: ShortageSocketEvent = { shortageId, actor };
    broadcastDriverTransportCargoChanged();

    socketClient?.broadcastToPage(
        shortageSocketPage(departmentSlug),
        eventName,
        event,
        { excludeClientId: options.sourceClientId },
    );
}
