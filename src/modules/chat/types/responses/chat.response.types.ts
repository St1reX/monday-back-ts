import type { chatOrderTypes } from '../../constants/chat.const.js';

export type ChatOrderType = typeof chatOrderTypes[keyof typeof chatOrderTypes];

export type ChatUserResponse = {
    id: number;
    username: string;
    department: string | null;
    avatar: string | null;
};

export type PrivateChatMessageResponse = {
    id: number;
    senderId: number;
    recipientId: number;
    senderName: string | null;
    recipientName: string | null;
    text: string;
    isMine: boolean;
    createdAt: string;
};

export type ChatGroupResponse = {
    id: string;
    name: string;
    createdById: number | null;
    createdByName: string | null;
    members: ChatUserResponse[];
    createdAt: string;
    updatedAt: string;
};

export type ChatGroupMessageResponse = {
    id: number;
    groupId: string;
    userId: number;
    username: string | null;
    text: string;
    isMine: boolean;
    createdAt: string;
};

export type ChatOrderResponse = {
    id: string;
    name: string | null;
    customer: string | null;
    department: string;
    type: ChatOrderType;
};

export type ChatOrderMessageResponse = {
    id: number;
    orderId: string;
    userId: number;
    username: string | null;
    userDept: string | null;
    userAvatar: string | null;
    text: string;
    deleted: boolean;
    deletedAt: string | null;
    deletedByName: string | null;
    readBy: string[];
    isMine: boolean;
    createdAt: string;
};

export type ChatOrderTypingResponse = {
    orderId: string;
    userId: number;
    username: string;
    userAvatar: string | null;
};

export type ChatUnreadCountsResponse = Record<string, number>;

export type ChatActionResponse = {
    message: string;
};
