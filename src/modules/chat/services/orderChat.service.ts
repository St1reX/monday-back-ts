import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    assertDepartmentAccess,
    getAccessibleDepartmentSlugs,
} from '../../../shared/access/access.service.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { toChatOrderMessageResponse } from '../mappers/chat.mapper.js';
import {
    type ChatOrderMessageWithDetails,
    ChatRepository,
} from '../repository/chat.repository.js';
import {
    broadcastOrderMessage,
    broadcastOrderMessageDeleted,
    broadcastOrderTyping,
} from '../sockets/chatSockets.js';
import type {
    ChatHistoryQuery,
    CreateOrderMessageRequest,
} from '../types/requests/chat.request.types.js';
import type {
    ChatOrderMessageCountsResponse,
    ChatOrderMessageResponse,
    ChatUnreadCountsResponse,
} from '../types/responses/chat.response.types.js';

const chatRepository = new ChatRepository();

export class OrderChatService {
    async getMessages(
        orderId: string,
        query: ChatHistoryQuery,
        user: AppUser,
    ): Promise<ChatOrderMessageResponse[]> {
        const order = await this.ensureStandardOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.departmentSlug,
            level: accessLevels.read,
        });
        const messages = await chatRepository.findOrderMessages({
            orderId: order.id,
            limit: query.limit,
        });

        return messages.map((message) => toChatOrderMessageResponse(message, user.id));
    }

    async createMessage(
        orderId: string,
        input: CreateOrderMessageRequest,
        user: AppUser,
    ): Promise<ChatOrderMessageResponse> {
        const order = await this.ensureStandardOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.departmentSlug,
            level: accessLevels.write,
        });
        const message = await chatRepository.createOrderMessage({
            orderId: order.id,
            userId: user.id,
            text: input.text,
        });
        const response = toChatOrderMessageResponse(message, user.id);

        broadcastOrderMessage(response, order.departmentSlug);

        return response;
    }

    async markAsRead(orderId: string, user: AppUser): Promise<void> {
        const order = await this.ensureStandardOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.departmentSlug,
            level: accessLevels.read,
        });
        await chatRepository.markOrderRead(order.id, user.id);
    }

    async notifyTyping(orderId: string, user: AppUser): Promise<void> {
        const order = await this.ensureStandardOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.departmentSlug,
            level: accessLevels.write,
        });
        broadcastOrderTyping({
            orderId,
            userId: user.id,
            username: user.username,
            userAvatar: user.avatar,
        }, order.departmentSlug);
    }

    async deleteMessage(
        orderId: string,
        messageId: number,
        user: AppUser,
    ): Promise<ChatOrderMessageResponse> {
        const order = await this.ensureStandardOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.departmentSlug,
            level: accessLevels.manage,
        });
        await this.ensureOrderMessageExists(order.id, messageId);

        const deletedMessage = await chatRepository.softDeleteOrderMessage({
            orderId: order.id,
            messageId,
            deletedById: user.id,
        });
        const response = toChatOrderMessageResponse(deletedMessage, user.id);

        broadcastOrderMessageDeleted(response, order.departmentSlug);

        return response;
    }

    async getUnreadCounts(user: AppUser): Promise<ChatUnreadCountsResponse> {
        return chatRepository.countOrderMessages(getAccessibleDepartmentSlugs(user), user.id);
    }

    async getMessageCounts(user: AppUser): Promise<ChatOrderMessageCountsResponse> {
        const departmentSlugs = getAccessibleDepartmentSlugs(user);
        const [total, unread] = await Promise.all([
            chatRepository.countOrderMessages(departmentSlugs),
            chatRepository.countOrderMessages(departmentSlugs, user.id),
        ]);

        return { total, unread };
    }

    private async ensureStandardOrderExists(
        orderId: string,
    ): Promise<{ id: number; departmentSlug: string }> {
        const order = await chatRepository.findStandardOrder(orderId);
        if (order) return order;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Zamówienie nie istnieje.',
        );
    }

    private async ensureOrderMessageExists(
        orderId: number,
        messageId: number,
    ): Promise<ChatOrderMessageWithDetails> {
        const message = await chatRepository.findOrderMessage({ orderId, messageId });
        if (message) return message;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Wiadomość czatu nie istnieje.',
        );
    }
}
