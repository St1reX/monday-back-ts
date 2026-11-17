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

export type ChatOrderMessageCountsResponse = {
    total: Record<string, number>;
    unread: ChatUnreadCountsResponse;
};

export type ChatActionResponse = {
    message: string;
};
