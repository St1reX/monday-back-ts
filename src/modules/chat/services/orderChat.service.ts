import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { chatOrderTypes } from '../constants/chat.const.js';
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
    ChatOrdersQuery,
    CreateOrderMessageRequest,
} from '../types/requests/chat.request.types.js';
import type {
    ChatOrderMessageResponse,
    ChatOrderResponse,
    ChatUnreadCountsResponse,
} from '../types/responses/chat.response.types.js';

const chatRepository = new ChatRepository();

export class OrderChatService {
    async getOrders(query: ChatOrdersQuery): Promise<ChatOrderResponse[]> {
        await this.ensureDepartmentExists(query.department);

        const orders = await chatRepository.findChatOrders(query);

        return orders.map((order) => {
            if ('productName' in order) {
                return {
                    id: String(order.id),
                    name: order.product?.model || order.productName,
                    customer: null,
                    department: order.department.slug,
                    type: chatOrderTypes.shortages,
                };
            }

            return {
                id: String(order.id),
                name: order.name,
                customer: order.company,
                department: order.department.slug,
                type: chatOrderTypes.orders,
            };
        });
    }

    async getMessages(
        orderId: string,
        query: ChatHistoryQuery,
        user: AppUser,
    ): Promise<ChatOrderMessageResponse[]> {
        const messages = await chatRepository.findOrderMessages({
            orderId,
            limit: query.limit,
        });

        return messages.map((message) => toChatOrderMessageResponse(message, user.id));
    }

    async createMessage(
        orderId: string,
        input: CreateOrderMessageRequest,
        user: AppUser,
    ): Promise<ChatOrderMessageResponse> {
        const message = await chatRepository.createOrderMessage({
            orderId,
            userId: user.id,
            text: input.text,
        });
        const response = toChatOrderMessageResponse(message, user.id);

        broadcastOrderMessage(
            response,
            (await chatRepository.findStandardOrderDepartmentSlug(orderId)) ?? undefined,
        );

        return response;
    }

    async markAsRead(orderId: string, user: AppUser): Promise<void> {
        await chatRepository.markOrderRead(orderId, user.id);
    }

    async notifyTyping(orderId: string, user: AppUser): Promise<void> {
        broadcastOrderTyping({
            orderId,
            userId: user.id,
            username: user.username,
            userAvatar: user.avatar,
        }, (await chatRepository.findStandardOrderDepartmentSlug(orderId)) ?? undefined);
    }

    async deleteMessage(
        orderId: string,
        messageId: number,
        user: AppUser,
    ): Promise<ChatOrderMessageResponse> {
        await this.ensureOrderMessageExists(orderId, messageId);

        const deletedMessage = await chatRepository.softDeleteOrderMessage({
            orderId,
            messageId,
            deletedById: user.id,
        });
        const response = toChatOrderMessageResponse(deletedMessage, user.id);

        broadcastOrderMessageDeleted(
            response,
            (await chatRepository.findStandardOrderDepartmentSlug(orderId)) ?? undefined,
        );

        return response;
    }

    async getUnreadCounts(user: AppUser): Promise<ChatUnreadCountsResponse> {
        const messages = await chatRepository.findUnreadOrderMessages(user.id);
        const counts: ChatUnreadCountsResponse = {};

        messages.forEach((message) => {
            counts[message.orderId] = (counts[message.orderId] || 0) + 1;
        });

        return counts;
    }

    private async ensureDepartmentExists(slug: string): Promise<void> {
        const departmentExists = await chatRepository.departmentExists(slug);
        if (departmentExists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Dział nie istnieje.',
        );
    }

    private async ensureOrderMessageExists(
        orderId: string,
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
