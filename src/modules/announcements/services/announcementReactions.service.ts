import type { AppUser } from '../../../types/appUser.types.js';
import { defaultAnnouncementReactionCounts } from '../constants/announcements.const.js';
import { AnnouncementsRepository } from '../repository/announcements.repository.js';
import type { ToggleAnnouncementReactionRequest } from '../types/requests/announcements.request.types.js';
import type { AnnouncementReactionResponse } from '../types/responses/announcements.response.types.js';
import { AnnouncementsService } from './announcements.service.js';

const announcementsRepository = new AnnouncementsRepository();
const announcementsService = new AnnouncementsService();

export class AnnouncementReactionsService {
    /** Po sprawdzeniu widoczności ustawia reakcję użytkownika lub usuwa identyczną, już istniejącą; zwraca aktualne liczniki i reakcję. */
    async toggleReaction(
        announcementId: number,
        input: ToggleAnnouncementReactionRequest,
        user: AppUser,
    ): Promise<AnnouncementReactionResponse> {
        await announcementsService.ensureUserCanSeeAnnouncement(announcementId, user);

        const currentReaction = await announcementsRepository.findReaction({
            announcementId,
            userId: user.id,
        });
        const userReaction = currentReaction?.reaction === input.reaction ? null : input.reaction;

        if (userReaction) {
            await announcementsRepository.saveReaction({
                announcementId,
                userId: user.id,
                reaction: userReaction,
            });
        } else {
            await announcementsRepository.deleteReaction({ announcementId, userId: user.id });
        }

        const reactionCounts = await announcementsService.getReactionCounts(announcementId);
        const reactions = reactionCounts[announcementId] || { ...defaultAnnouncementReactionCounts };

        return { reactions, userReaction };
    }
}
