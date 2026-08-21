import type {
    AnnouncementCommentWithUser,
    AnnouncementStatsUser,
    AnnouncementWithAuthor,
    AnnouncementWithRead,
} from '../repository/announcements.repository.js';
import type {
    AnnouncementCommentResponse,
    AnnouncementResponse,
    AnnouncementStatsResponse,
} from '../types/announcements.response.types.js';

export function toAnnouncementResponse(announcement: AnnouncementWithAuthor): AnnouncementResponse {
    return {
        id: announcement.id,
        title: announcement.title,
        content: announcement.content,
        target: announcement.target,
        createdBy: announcement.createdBy,
        creatorName: announcement.author?.username || null,
        createdAt: announcement.createdAt.toISOString(),
    };
}

export function toAnnouncementWithReadResponse(announcement: AnnouncementWithRead): AnnouncementResponse {
    return {
        ...toAnnouncementResponse(announcement),
        isRead: announcement.reads.length > 0,
    };
}

export function toAnnouncementCommentResponse(
    comment: AnnouncementCommentWithUser,
): AnnouncementCommentResponse {
    return {
        id: comment.id,
        announcementId: comment.announcementId,
        userId: comment.userId,
        parentCommentId: comment.parentCommentId,
        comment: comment.comment,
        username: comment.user?.username || null,
        createdAt: comment.createdAt.toISOString(),
    };
}

export function toAnnouncementStatsResponse(user: AnnouncementStatsUser): AnnouncementStatsResponse {
    const read = user.announcementReads[0] || null;

    return {
        username: user.username,
        department: user.department,
        isRead: Boolean(read),
        readAt: read?.readAt.toISOString() || null,
    };
}
