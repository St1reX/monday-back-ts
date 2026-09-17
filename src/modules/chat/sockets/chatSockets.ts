import { socketClient } from '../../../sockets/socketClientInstance.js';
import { userRoom } from '../../../sockets/socketRooms.js';
import { orderChatRefreshPages, orderChatSocketPage } from './chatSocketPages.js';
import type {
    ChatGroupMessageResponse,
    ChatGroupResponse,
    ChatOrderMessageResponse,
    ChatOrderTypingResponse,
    PrivateChatMessageResponse,
} from '../types/responses/chat.response.types.js';

export function broadcastPrivateMessage(message: PrivateChatMessageResponse): void {
    socketClient?.broadcastToRooms(
        [userRoom(message.senderId), userRoom(message.recipientId)],
        'chat_private_message_created',
        message,
    );
}

export function broadcastGroupCreated(group: ChatGroupResponse): void {
    socketClient?.broadcastToRooms(
        group.members.map((member) => userRoom(member.id)),
        'chat_group_created',
        group,
    );
}

export function broadcastGroupUpdated(group: ChatGroupResponse): void {
    socketClient?.broadcastToRooms(
        group.members.map((member) => userRoom(member.id)),
        'chat_group_updated',
        group,
    );
}

export function broadcastGroupDeleted(group: ChatGroupResponse): void {
    socketClient?.broadcastToRooms(
        group.members.map((member) => userRoom(member.id)),
        'chat_group_deleted',
        { id: group.id },
    );
}

export function broadcastGroupMessage(message: ChatGroupMessageResponse, memberIds: number[]): void {
    socketClient?.broadcastToRooms(memberIds.map(userRoom), 'chat_group_message_created', message);
}

export function broadcastOrderMessage(message: ChatOrderMessageResponse, departmentSlug?: string): void {
    socketClient?.broadcastToPages(orderChatRefreshPages, 'chat_order_message_created', message);
    if (departmentSlug) {
        socketClient?.broadcastToPage(
            orderChatSocketPage(departmentSlug),
            'chat_order_message_created',
            message,
        );
    }
}

export function broadcastOrderMessageDeleted(
    message: ChatOrderMessageResponse,
    departmentSlug?: string,
): void {
    socketClient?.broadcastToPages(orderChatRefreshPages, 'chat_order_message_deleted', message);
    if (departmentSlug) {
        socketClient?.broadcastToPage(
            orderChatSocketPage(departmentSlug),
            'chat_order_message_deleted',
            message,
        );
    }
}

export function broadcastOrderTyping(typing: ChatOrderTypingResponse, departmentSlug?: string): void {
    socketClient?.broadcastToPages(orderChatRefreshPages, 'chat_order_typing_started', typing);
    if (departmentSlug) {
        socketClient?.broadcastToPage(
            orderChatSocketPage(departmentSlug),
            'chat_order_typing_started',
            typing,
        );
    }
}
