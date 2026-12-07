import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { accessLevels, hasRequiredAccessLevel } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { defaultAnnouncementReactionCounts } from '../constants/announcements.const.js';
import { broadcastAnnouncementCreated } from '../sockets/announcementSockets.js';
import {
    toAnnouncementCommentResponse,
    toAnnouncementResponse,
    toAnnouncementStatsResponse,
    toAnnouncementWithReadResponse,
} from '../mappers/announcement.mapper.js';
import {
    type AnnouncementWithAuthor,
    AnnouncementsRepository,
} from '../repository/announcements.repository.js';
import type { AnnouncementRequest } from '../types/requests/announcements.request.types.js';
import type {
    AnnouncementCommentResponse,
    AnnouncementMarkAllReadResponse,
    AnnouncementReactionCountsResponse,
    AnnouncementResponse,
    AnnouncementStatsResponse,
    AnnouncementTargetResponse,
    AnnouncementUnreadCountResponse,
} from '../types/responses/announcements.response.types.js';

const announcementsRepository = new AnnouncementsRepository();

export class AnnouncementsService {
    /** Zwraca użytkowników dostępnych do wskazania jako odbiorcy ogłoszenia, uporządkowanych według loginu. */
    async getTargets(): Promise<AnnouncementTargetResponse[]> {
        return announcementsRepository.findTargets();
    }

    /** Zwraca widoczne ogłoszenia od najnowszych, uzupełniając odczyt użytkownika, reakcje i komentarze. */
    async getAnnouncements(user: AppUser): Promise<AnnouncementResponse[]> {
        const canManageAnnouncements = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.announcements &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
        const [announcements, reactions, userReactions, comments] = await Promise.all([
            announcementsRepository.findAnnouncements({ userId: user.id, canManageAnnouncements }),
            this.getReactionCounts(),
            announcementsRepository.findUserReactions(user.id),
            announcementsRepository.findComments(),
        ]);

        const userReactionMap = new Map(
            userReactions.map((reaction) => [reaction.announcementId, reaction.reaction]),
        );
        const commentsMap = new Map<number, AnnouncementCommentResponse[]>();

        comments.forEach((comment) => {
            commentsMap.set(comment.announcementId, [
                ...(commentsMap.get(comment.announcementId) || []),
                toAnnouncementCommentResponse(comment),
            ]);
        });

        return announcements.map((announcement) => {
            const announcementComments = commentsMap.get(announcement.id) || [];

            return {
                ...toAnnouncementWithReadResponse(announcement),
                reactions: reactions[announcement.id] || { ...defaultAnnouncementReactionCounts },
                userReaction: userReactionMap.get(announcement.id) || null,
                comments: announcementComments,
                commentsCount: announcementComments.length,
            };
        });
    }

    /** Zwraca liczbę widocznych ogłoszeń bez zapisanego odczytu bieżącego użytkownika. */
    async getUnreadCount(user: AppUser): Promise<AnnouncementUnreadCountResponse> {
        const canManageAnnouncements = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.announcements &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
        const unreadAnnouncements = await announcementsRepository.findUnreadAnnouncements({
            userId: user.id,
            canManageAnnouncements,
        });

        return { count: unreadAnnouncements.length };
    }

    /** Zwraca widoczne, nieprzeczytane ogłoszenia od najnowszych, bez uzupełniania reakcji i komentarzy. */
    async getUnreadAnnouncements(user: AppUser): Promise<AnnouncementResponse[]> {
        const canManageAnnouncements = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.announcements &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
        const unreadAnnouncements = await announcementsRepository.findUnreadAnnouncements({
            userId: user.id,
            canManageAnnouncements,
        });

        return unreadAnnouncements.map(toAnnouncementResponse);
    }

    /**
     * Tworzy ogłoszenie i odczyt autora w transakcji; sprawdza odbiorców, usuwa powtórzenia i pomija autora na ich liście.
     * Pusta lista oznacza ogłoszenie ogólne; po zapisie wysyła socket wybranym odbiorcom albo wszystkim poza autorem.
     */
    async createAnnouncement(
        input: AnnouncementRequest,
        user: AppUser,
    ): Promise<AnnouncementResponse> {
        await this.ensureTargetUsersExist(input.targetUserIds);

        const targetUserIds = [...new Set(input.targetUserIds)].filter((userId) => userId !== user.id);

        const announcement = await announcementsRepository.createAnnouncement({
            userId: user.id,
            data: { ...input, targetUserIds },
        });
        const recipientUserIds = await announcementsRepository.findAnnouncementRecipientIds({
            targetUserIds,
            excludeUserId: user.id,
        });
        broadcastAnnouncementCreated(announcement.id, recipientUserIds);

        const response = {
            ...toAnnouncementResponse(announcement),
            isRead: true,
        };

        return response;
    }

    /** Aktualizuje treść i zastępuje listę odbiorców po sprawdzeniu ich istnienia, pomijając autora; zachowuje wcześniejsze odczyty. */
    async updateAnnouncement(id: number, input: AnnouncementRequest): Promise<AnnouncementResponse> {
        const existingAnnouncement = await this.ensureAnnouncementExists(id);
        await this.ensureTargetUsersExist(input.targetUserIds);

        const targetUserIds = [...new Set(input.targetUserIds)].filter(
            (userId) => userId !== existingAnnouncement.createdBy,
        );

        const announcement = await announcementsRepository.updateAnnouncement({
            id,
            data: { ...input, targetUserIds },
        });

        return toAnnouncementResponse(announcement);
    }

    /** Trwale usuwa ogłoszenie po sprawdzeniu jego istnienia. */
    async deleteAnnouncement(id: number): Promise<void> {
        await this.ensureAnnouncementExists(id);
        await announcementsRepository.deleteAnnouncement(id);

    }

    /** Po sprawdzeniu widoczności zapisuje odczyt ogłoszenia użytkownika; ponowny odczyt aktualizuje jego datę. */
    async markAsRead(id: number, user: AppUser): Promise<void> {
        await this.ensureUserCanSeeAnnouncement(id, user);
        await announcementsRepository.markAsRead(id, user.id);
    }

    /** Zapisuje odczyt wszystkich aktualnie widocznych nieprzeczytanych ogłoszeń i zwraca ich liczbę. */
    async markAllAsRead(user: AppUser): Promise<AnnouncementMarkAllReadResponse> {
        const canManageAnnouncements = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.announcements &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
        const unreadAnnouncements = await announcementsRepository.findUnreadAnnouncements({
            userId: user.id,
            canManageAnnouncements,
        });
        if (unreadAnnouncements.length === 0) return { marked: 0 };

        await announcementsRepository.markManyAsRead(
            unreadAnnouncements.map((announcement) => announcement.id),
            user.id,
        );

        return { marked: unreadAnnouncements.length };
    }

    /** Zwraca odczyty wskazanych odbiorców lub wszystkich użytkowników dla ogłoszenia ogólnego, najpierw przeczytane, potem według loginu. */
    async getAnnouncementStats(id: number): Promise<AnnouncementStatsResponse[]> {
        const announcement = await this.ensureAnnouncementExists(id);
        const users = await announcementsRepository.findStatsUsers({
            announcementId: id,
            targetUserIds: announcement.targets.map((target) => target.userId),
        });

        return users
            .map(toAnnouncementStatsResponse)
            .sort((first, second) =>
                Number(second.isRead) - Number(first.isRead) ||
                first.username.localeCompare(second.username),
            );
    }

    /** Zlicza obsługiwane reakcje like, heart i sad dla jednego lub wszystkich ogłoszeń, grupując wynik według ID ogłoszenia. */
    async getReactionCounts(announcementId?: number): Promise<Record<number, AnnouncementReactionCountsResponse>> {
        const rows = await announcementsRepository.countReactions(announcementId);
        const reactions: Record<number, AnnouncementReactionCountsResponse> = {};

        rows.forEach((row) => {
            const reactionCounts = reactions[row.announcementId] || { ...defaultAnnouncementReactionCounts };
            reactions[row.announcementId] = reactionCounts;

            if (
                row.reaction === 'like' ||
                row.reaction === 'heart' ||
                row.reaction === 'sad'
            ) {
                reactionCounts[row.reaction] = row._count.reaction;
            }
        });

        return reactions;
    }

    /**
     * Zwraca ogłoszenie widoczne według odbiorców i uprawnienia announcements.manage.
     * Dla manage dopuszcza ogłoszenia z autorem oraz skierowane do użytkownika; dla pozostałych ogólne oraz skierowane do użytkownika.
     * Brak ogłoszenia zgłasza jako 404, a istniejące bez dostępu jako 403.
     */
    async ensureUserCanSeeAnnouncement(id: number, user: AppUser): Promise<AnnouncementWithAuthor> {
        const canManageAnnouncements = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.announcements &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
        const announcement = await announcementsRepository.findVisibleAnnouncementById({
            id,
            userId: user.id,
            canManageAnnouncements,
        });
        if (announcement) return announcement;

        await this.ensureAnnouncementExists(id);

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak dostępu do tego ogłoszenia.',
        );
    }

    private async ensureAnnouncementExists(id: number): Promise<AnnouncementWithAuthor> {
        const announcement = await announcementsRepository.findAnnouncementById(id);
        if (announcement) return announcement;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Ogłoszenie nie istnieje.',
        );
    }

    private async ensureTargetUsersExist(targetUserIds: number[]): Promise<void> {
        if (targetUserIds.length === 0) return;

        const uniqueTargetUserIds = [...new Set(targetUserIds)];
        const usersCount = await announcementsRepository.countUsersByIds(uniqueTargetUserIds);
        if (usersCount === uniqueTargetUserIds.length) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Wybrany odbiorca ogłoszenia nie istnieje.',
        );
    }
}
