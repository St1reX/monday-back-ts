import { notificationSocketEvents } from './notificationsSocketEvents.const.js';
import { socketClient } from '../../../sockets/socketClientInstance.js';
import { userRoom } from '../../../sockets/socketRooms.js';

export function broadcastNotificationCreated(userIds: number[]): void {
    socketClient?.broadcastToRooms(userIds.map(userRoom), notificationSocketEvents.created);
}
