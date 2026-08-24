import { socketClient } from '../../../sockets/socketClientInstance.js';
import type {
    AnnouncementCommentResponse,
    AnnouncementReactionCountsResponse,
    AnnouncementResponse,
} from '../types/announcements.response.types.js';

const announcementListSocketPages = [
    'global-widget',
];

const announcementDetailsSocketPages = [
    'admin-announcements',
    'announcements-page',
];

export function broadcastAnnouncementCreated(announcement: AnnouncementResponse): void {
    socketClient?.broadcastToPages(announcementListSocketPages, 'new_announcement', announcement);
}

export function broadcastAnnouncementDeleted(id: number): void {
    socketClient?.broadcastToPages(announcementListSocketPages, 'announcement_deleted', { id });
}

export function broadcastAnnouncementCommentAdded(
    announcementId: number,
    comment: AnnouncementCommentResponse,
): void {
    socketClient?.broadcastToPages(announcementDetailsSocketPages, 'announcement_comment_added', {
        announcementId,
        comment,
    });
}

export function broadcastAnnouncementReactionUpdated(input: {
    announcementId: number;
    reactions: AnnouncementReactionCountsResponse;
    userId: number;
    userReaction: string | null;
}): void {
    socketClient?.broadcastToPages(announcementDetailsSocketPages, 'announcement_reaction_updated', input);
}
