import { socketClient } from '../../../sockets/socketClientInstance.js';
import { announcementDetailsSocketPages } from './announcementSocketPages.js';
import type {
    AnnouncementCommentResponse,
    AnnouncementReactionCountsResponse,
} from '../types/announcements.response.types.js';

export function broadcastAnnouncementCommentAdded(
    announcementId: number,
    comment: AnnouncementCommentResponse,
): void {
    socketClient?.broadcastToPages(announcementDetailsSocketPages, 'announcements_announcement_comment_added', {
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
    socketClient?.broadcastToPages(announcementDetailsSocketPages, 'announcements_announcement_reaction_updated', input);
}
