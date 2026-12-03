import { chatSocketEvents } from './chatSocketEvents.const.js';
import { socketClient } from '../../../sockets/socketClientInstance.js';
import { orderChatSocketPage } from './chatSocketPages.js';
import type {
    ChatOrderMessageResponse,
    ChatOrderTypingResponse,
} from '../types/responses/chat.response.types.js';

export function broadcastOrderMessage(message: ChatOrderMessageResponse, departmentSlug?: string): void {
    if (departmentSlug) {
        socketClient?.broadcastToPage(
            orderChatSocketPage(departmentSlug),
            chatSocketEvents.messageCreated,
            message,
        );
    }
}

export function broadcastOrderMessageDeleted(
    message: ChatOrderMessageResponse,
    departmentSlug?: string,
): void {
    if (departmentSlug) {
        socketClient?.broadcastToPage(
            orderChatSocketPage(departmentSlug),
            chatSocketEvents.messageDeleted,
            message,
        );
    }
}

export function broadcastOrderTyping(typing: ChatOrderTypingResponse, departmentSlug?: string): void {
    if (departmentSlug) {
        socketClient?.broadcastToPage(
            orderChatSocketPage(departmentSlug),
            chatSocketEvents.typingStarted,
            typing,
        );
    }
}
