import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { toAnnouncementCommentResponse } from '../mappers/announcement.mapper.js';
import { AnnouncementsRepository } from '../repository/announcements.repository.js';
import type { AddAnnouncementCommentRequest } from '../types/requests/announcements.request.types.js';
import type { AnnouncementCommentResponse } from '../types/responses/announcements.response.types.js';
import { AnnouncementsService } from './announcements.service.js';

const announcementsRepository = new AnnouncementsRepository();
const announcementsService = new AnnouncementsService();

export class AnnouncementCommentsService {
    /** Dodaje komentarz po sprawdzeniu widoczności ogłoszenia; odpowiedź wymaga komentarza nadrzędnego należącego do tego samego ogłoszenia. */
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
