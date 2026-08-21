import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toAnnouncementCommentResponse } from '../mappers/announcement.mapper.js';
import { AnnouncementsRepository } from '../repository/announcements.repository.js';
import { broadcastAnnouncementCommentAdded } from '../sockets/announcementSockets.js';
import type { AddAnnouncementCommentRequest } from '../types/announcements.request.types.js';
import type { AnnouncementCommentResponse } from '../types/announcements.response.types.js';
import { AnnouncementsService } from './announcements.service.js';

const announcementsRepository = new AnnouncementsRepository();
const announcementsService = new AnnouncementsService();

export class AnnouncementCommentsService {
    async addComment(
        announcementId: number,
        input: AddAnnouncementCommentRequest,
        user: AppUser,
    ): Promise<AnnouncementCommentResponse> {
        await announcementsService.ensureUserCanSeeAnnouncement(announcementId, user);

        if (input.parentCommentId) {
            await this.ensureParentCommentExists(announcementId, input.parentCommentId);
        }

        const comment = await announcementsRepository.createComment({
            announcementId,
            userId: user.id,
            comment: input.comment,
            parentCommentId: input.parentCommentId || null,
        });
        const response = toAnnouncementCommentResponse(comment);

        broadcastAnnouncementCommentAdded(announcementId, response);

        return response;
    }

    private async ensureParentCommentExists(announcementId: number, parentCommentId: number): Promise<void> {
        const comment = await announcementsRepository.findCommentById(parentCommentId);
        if (comment?.announcementId === announcementId) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Komentarz nadrzędny nie istnieje.',
        );
    }
}
