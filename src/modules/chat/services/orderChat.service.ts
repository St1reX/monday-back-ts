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
    /**
     * Zwraca ostatnie wiadomości standardowego zamówienia do podanego limitu, od najstarszej w pobranym zestawie.
     * Sprawdza dostęp do działu; uwzględnia także rekordy wiadomości oznaczonych jako usunięte.
     */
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

    /** Zapisuje wiadomość standardowego zamówienia i odczyt autora w jednej transakcji po sprawdzeniu dostępu; wysyła socket wiadomości. */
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

    /** Po sprawdzeniu dostępu oznacza cudze, nieusunięte wiadomości standardowego zamówienia jako przeczytane przez użytkownika. */
    async markAsRead(orderId: string, user: AppUser): Promise<void> {
        const order = await this.ensureStandardOrderExists(orderId);
        assertDepartmentAccess(user, {
            department: order.departmentSlug,
            level: accessLevels.read,
        });
        await chatRepository.markOrderRead(order.id, user.id);
    }

    /** Po sprawdzeniu standardowego zamówienia i dostępu do działu wysyła socket pisania użytkownika, bez zapisu w bazie. */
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

    /**
     * Sprawdza dostęp do działu i przynależność wiadomości do standardowego zamówienia, po czym zapisuje datę i autora usunięcia.
     * Zachowuje rekord wiadomości i wysyła socket usunięcia.
     */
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

    /** Zwraca liczniki cudzych, nieusuniętych i nieprzeczytanych wiadomości według zamówienia w działach dostępnych użytkownikowi. */
    async getUnreadCounts(user: AppUser): Promise<ChatUnreadCountsResponse> {
        return chatRepository.countOrderMessages(getAccessibleDepartmentSlugs(user), user.id);
    }

    /** Zwraca liczniki wszystkich nieusuniętych oraz cudzych nieprzeczytanych wiadomości według zamówienia w dostępnych działach. */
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
