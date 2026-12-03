import { announcementSocketEvents } from './announcementsSocketEvents.const.js';
import { socketClient } from '../../../sockets/socketClientInstance.js';
import { userRoom } from '../../../sockets/socketRooms.js';

export function broadcastAnnouncementCreated(announcementId: number, userIds: number[]): void {
    socketClient?.broadcastToRooms(
        userIds.map(userRoom),
        announcementSocketEvents.created,
        { announcementId },
    );
}
