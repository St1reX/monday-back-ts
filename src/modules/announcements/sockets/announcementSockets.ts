import { socketClient } from '../../../sockets/socketClientInstance.js';
import { userRoom } from '../../../sockets/socketRooms.js';

export function broadcastAnnouncementCreated(announcementId: number, userIds: number[]): void {
    socketClient?.broadcastToRooms(
        userIds.map(userRoom),
        'announcement_created',
        { announcementId },
    );
}
