import type { AnnouncementReaction } from '../../constants/announcements.const.js';

export type AnnouncementTargetResponse = {
    id: number;
    username: string;
    avatar: string | null;
};

export type AnnouncementReactionCountsResponse = Record<AnnouncementReaction, number>;

export type AnnouncementCommentResponse = {
    id: number;
    announcementId: number;
    userId: number;
    parentCommentId: number | null;
    comment: string;
    username: string | null;
    createdAt: string;
};

export type AnnouncementTargetUserResponse = {
    id: number;
    username: string;
    avatar: string | null;
};

export type AnnouncementResponse = {
    id: number;
    title: string;
    content: string;
    createdBy: number | null;
    creatorName: string | null;
    isForAll: boolean;
    targetUsers: AnnouncementTargetUserResponse[];
    isRead?: boolean;
    reactions?: AnnouncementReactionCountsResponse;
    userReaction?: string | null;
    comments?: AnnouncementCommentResponse[];
    commentsCount?: number;
    createdAt: string;
};

export type AnnouncementUnreadCountResponse = {
    count: number;
};

export type AnnouncementReactionResponse = {
    reactions: AnnouncementReactionCountsResponse;
    userReaction: string | null;
};

export type AnnouncementMarkAllReadResponse = {
    marked: number;
};

export type AnnouncementStatsResponse = {
    username: string;
    department: string | null;
    isRead: boolean;
    readAt: string | null;
};

export type AnnouncementActionResponse = {
    message: string;
};
