import type { ChatOrderMessageWithDetails } from '../repository/chat.repository.js';
import type { ChatOrderMessageResponse } from '../types/responses/chat.response.types.js';
import moment from '../../../shared/utils/date/formatDate.js';

export function toChatOrderMessageResponse(
    message: ChatOrderMessageWithDetails,
    currentUserId: number,
): ChatOrderMessageResponse {
    return {
        id: message.id,
        orderId: String(message.orderId),
        userId: message.userId,
        username: message.user?.username || null,
        userDept: message.user?.department || null,
        userAvatar: message.user?.avatar || null,
        text: message.deletedAt ? '' : message.text,
        deleted: Boolean(message.deletedAt),
        deletedAt: message.deletedAt
            ? moment(message.deletedAt).toISOString()
            : null,
        deletedByName: message.deletedBy?.username || null,
        readBy: message.reads.map((read) => read.user.username),
        isMine: message.userId === currentUserId,
        createdAt: moment(message.createdAt).toISOString(),
    };
}
