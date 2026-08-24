import { socketClient } from '../../../sockets/socketClientInstance.js';
import { userRoom } from '../../../sockets/socketRooms.js';
import type {
    ChatGroupMessageResponse,
    ChatGroupResponse,
    ChatOrderMessageResponse,
    PrivateChatMessageResponse,
} from '../types/chat.response.types.js';

const orderChatRefreshPages = [
    'order-chat-integration',
    'warehouse-menu',
    'orders-menu',
    'progi-index',
];

export function broadcastPrivateMessage(message: PrivateChatMessageResponse): void {
    socketClient?.broadcastToRooms(
        [userRoom(message.senderId), userRoom(message.recipientId)],
        'chat:private_message',
        message,
    );
}

export function broadcastGroupCreated(group: ChatGroupResponse): void {
    socketClient?.broadcastToRooms(
        group.members.map((member) => userRoom(member.id)),
        'chat:group_created',
        group,
    );
}

export function broadcastGroupUpdated(group: ChatGroupResponse): void {
    socketClient?.broadcastToRooms(
        group.members.map((member) => userRoom(member.id)),
        'chat:group_updated',
        group,
    );
}

export function broadcastGroupDeleted(group: ChatGroupResponse): void {
    socketClient?.broadcastToRooms(
        group.members.map((member) => userRoom(member.id)),
        'chat:group_deleted',
        { id: group.id },
    );
}

export function broadcastGroupMessage(message: ChatGroupMessageResponse, memberIds: number[]): void {
    socketClient?.broadcastToRooms(memberIds.map(userRoom), 'chat:group_message', message);
}

export function broadcastOrderMessage(message: ChatOrderMessageResponse): void {
    socketClient?.broadcastToPages(orderChatRefreshPages, 'chat:order_message', message);
}

export function broadcastOrderMessageDeleted(message: ChatOrderMessageResponse): void {
    socketClient?.broadcastToPages(orderChatRefreshPages, 'chat:order_message_deleted', message);
}
