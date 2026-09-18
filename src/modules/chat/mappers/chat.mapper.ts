import type {
    ChatGroupMessageWithUser,
    ChatGroupWithDetails,
    ChatOrderMessageWithDetails,
    ChatPrivateMessageWithUsers,
} from '../repository/chat.repository.js';
import type {
    ChatGroupMessageResponse,
    ChatGroupResponse,
    ChatOrderMessageResponse,
    PrivateChatMessageResponse,
} from '../types/responses/chat.response.types.js';
import moment from '../../../shared/utils/formatDate.js';

export function toPrivateChatMessageResponse(
    message: ChatPrivateMessageWithUsers,
    currentUserId: number,
): PrivateChatMessageResponse {
    return {
        id: message.id,
        senderId: message.senderId,
        recipientId: message.recipientId,
        senderName: message.sender?.username || null,
        recipientName: message.recipient?.username || null,
        text: message.text,
        isMine: message.senderId === currentUserId,
        createdAt: moment(message.createdAt).toISOString(),
    };
}

export function toChatGroupResponse(
    group: ChatGroupWithDetails,
): ChatGroupResponse {
    return {
        id: group.id,
        name: group.name,
        createdById: group.createdById,
        createdByName: group.createdBy?.username || null,
        members: group.members.map((member) => ({
            id: member.userId,
            username: member.user.username,
            department: member.user.department,
            avatar: member.user.avatar,
        })),
        createdAt: moment(group.createdAt).toISOString(),
        updatedAt: moment(group.updatedAt).toISOString(),
    };
}

export function toChatGroupMessageResponse(
    message: ChatGroupMessageWithUser,
    currentUserId: number,
): ChatGroupMessageResponse {
    return {
        id: message.id,
        groupId: message.groupId,
        userId: message.userId,
        username: message.user?.username || null,
        text: message.text,
        isMine: message.userId === currentUserId,
        createdAt: moment(message.createdAt).toISOString(),
    };
}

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
