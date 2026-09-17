import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import {
    toPrivateChatMessageResponse,
} from '../mappers/chat.mapper.js';
import { ChatRepository } from '../repository/chat.repository.js';
import { broadcastPrivateMessage } from '../sockets/chatSockets.js';
import type {
    ChatHistoryQuery,
    CreatePrivateMessageRequest,
} from '../types/requests/chat.request.types.js';
import type {
    ChatUnreadCountsResponse,
    ChatUserResponse,
    PrivateChatMessageResponse,
} from '../types/responses/chat.response.types.js';

const chatRepository = new ChatRepository();

export class ChatService {
    async getUsers(): Promise<ChatUserResponse[]> {
        return chatRepository.findUsers();
    }

    async getPrivateMessages(
        partnerId: number,
        query: ChatHistoryQuery,
        user: AppUser,
    ): Promise<PrivateChatMessageResponse[]> {
        await this.ensureUserExists(partnerId);

        const messages = await chatRepository.findPrivateMessages({
            userId: user.id,
            partnerId,
            limit: query.limit,
        });

        return messages.map((message) => toPrivateChatMessageResponse(message, user.id));
    }

    async createPrivateMessage(
        partnerId: number,
        input: CreatePrivateMessageRequest,
        user: AppUser,
    ): Promise<PrivateChatMessageResponse> {
        await this.ensureUserExists(partnerId);

        const message = await chatRepository.createPrivateMessage({
            senderId: user.id,
            recipientId: partnerId,
            text: input.text,
        });
        const response = toPrivateChatMessageResponse(message, user.id);

        broadcastPrivateMessage(response);

        return response;
    }

    async markPrivateConversationRead(partnerId: number, user: AppUser): Promise<void> {
        await this.ensureUserExists(partnerId);
        await chatRepository.markPrivateConversationRead({
            userId: user.id,
            partnerId,
        });
    }

    async getPrivateUnreadCounts(user: AppUser): Promise<ChatUnreadCountsResponse> {
        const messages = await chatRepository.findUnreadPrivateMessages(user.id);
        const counts: ChatUnreadCountsResponse = {};

        messages.forEach((message) => {
            counts[String(message.senderId)] = (counts[String(message.senderId)] || 0) + 1;
        });

        return counts;
    }

    private async ensureUserExists(id: number): Promise<void> {
        const user = await chatRepository.findUserById(id);
        if (user) return;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Użytkownik nie istnieje.',
        );
    }
}
