import type { Announcement } from '@prisma/client';
import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { accessLevels, hasRequiredAccessLevel } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { defaultAnnouncementReactionCounts } from '../constants/announcements.const.js';
import {
    toAnnouncementCommentResponse,
    toAnnouncementResponse,
    toAnnouncementStatsResponse,
    toAnnouncementWithReadResponse,
} from '../mappers/announcement.mapper.js';
import { AnnouncementsRepository } from '../repository/announcements.repository.js';
import {
    broadcastAnnouncementCreated,
    broadcastAnnouncementDeleted,
} from '../sockets/announcementSockets.js';
import type { AnnouncementRequest } from '../types/announcements.request.types.js';
import type {
    AnnouncementMarkAllReadResponse,
    AnnouncementCommentResponse,
    AnnouncementReactionCountsResponse,
    AnnouncementResponse,
    AnnouncementStatsResponse,
    AnnouncementTargetResponse,
    AnnouncementUnreadCountResponse,
} from '../types/announcements.response.types.js';

const announcementsRepository = new AnnouncementsRepository();

export class AnnouncementsService {
    async getTargets(): Promise<AnnouncementTargetResponse[]> {
        return announcementsRepository.findTargets();
    }

    async getAnnouncements(user: AppUser): Promise<AnnouncementResponse[]> {
        const [announcements, reactions, userReactions, comments] = await Promise.all([
            announcementsRepository.findAnnouncements(user.id),
            this.getReactionCounts(),
            announcementsRepository.findUserReactions(user.id),
            announcementsRepository.findComments(),
        ]);

        const userReactionMap = new Map(
            userReactions.map((reaction) => [reaction.announcementId, reaction.reaction]),
        );
        const commentsMap = new Map<number, AnnouncementCommentResponse[]>();
        const mappedComments = comments.map((comment) => ({
            announcementId: comment.announcementId,
            response: toAnnouncementCommentResponse(comment),
        }));

        mappedComments.forEach((comment) => {
            commentsMap.set(comment.announcementId, [
                ...(commentsMap.get(comment.announcementId) || []),
                comment.response,
            ]);
        });

        return announcements
            .filter((announcement) => this.isAnnouncementVisibleForUser(announcement, user))
            .map((announcement) => {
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

    async getUnreadCount(user: AppUser): Promise<AnnouncementUnreadCountResponse> {
        const unreadAnnouncements = await this.getVisibleUnreadAnnouncements(user);

        return { count: unreadAnnouncements.length };
    }

    async getUnreadAnnouncements(user: AppUser): Promise<AnnouncementResponse[]> {
        const unreadAnnouncements = await this.getVisibleUnreadAnnouncements(user);

        return unreadAnnouncements.map(toAnnouncementResponse);
    }

    async createAnnouncement(
        input: AnnouncementRequest,
        user: AppUser,
    ): Promise<AnnouncementResponse> {
        const announcement = await announcementsRepository.createAnnouncement({
            userId: user.id,
            data: input,
            target: input.targets.length > 0 ? JSON.stringify(input.targets) : 'all',
        });
        const response = {
            ...toAnnouncementResponse(announcement),
            isRead: true,
        };

        broadcastAnnouncementCreated(response);

        return response;
    }

    async updateAnnouncement(id: number, input: AnnouncementRequest): Promise<AnnouncementResponse> {
        await this.ensureAnnouncementExists(id);

        const announcement = await announcementsRepository.updateAnnouncement({
            id,
            data: input,
            target: input.targets.length > 0 ? JSON.stringify(input.targets) : 'all',
        });

        return toAnnouncementResponse(announcement);
    }

    async deleteAnnouncement(id: number): Promise<void> {
        await this.ensureAnnouncementExists(id);
        await announcementsRepository.deleteAnnouncement(id);

        broadcastAnnouncementDeleted(id);
    }

    async markAsRead(id: number, user: AppUser): Promise<void> {
        await this.ensureUserCanSeeAnnouncement(id, user);
        await announcementsRepository.markAsRead(id, user.id);
    }

    async markAllAsRead(user: AppUser): Promise<AnnouncementMarkAllReadResponse> {
        const unreadAnnouncements = await this.getVisibleUnreadAnnouncements(user);
        if (unreadAnnouncements.length === 0) return { marked: 0 };

        await announcementsRepository.markManyAsRead(
            unreadAnnouncements.map((announcement) => announcement.id),
            user.id,
        );

        return { marked: unreadAnnouncements.length };
    }

    async getAnnouncementStats(id: number): Promise<AnnouncementStatsResponse[]> {
        await this.ensureAnnouncementExists(id);

        const users = await announcementsRepository.findStatsUsers(id);

        return users
            .map(toAnnouncementStatsResponse)
            .sort((first, second) =>
                Number(second.isRead) - Number(first.isRead) ||
                first.username.localeCompare(second.username),
            );
    }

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

    async ensureUserCanSeeAnnouncement(id: number, user: AppUser): Promise<Announcement> {
        const announcement = await this.ensureAnnouncementExists(id);
        if (this.isAnnouncementVisibleForUser(announcement, user)) return announcement;

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak dostępu do tego ogłoszenia.',
        );
    }

    isAnnouncementVisibleForUser(announcement: Pick<Announcement, 'target'>, user: AppUser): boolean {
        const canManageAnnouncements = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.announcements &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );

        if (canManageAnnouncements) return true;

        if (!announcement.target || announcement.target === 'all') return true;

        try {
            const targets = JSON.parse(announcement.target) as unknown;
            return Array.isArray(targets) && targets.includes(user.username);
        } catch {
            return announcement.target === user.username;
        }
    }

    private async getVisibleUnreadAnnouncements(user: AppUser) {
        const unreadAnnouncements = await announcementsRepository.findUnreadAnnouncements(user.id);

        return unreadAnnouncements.filter((announcement) =>
            this.isAnnouncementVisibleForUser(announcement, user),
        );
    }

    private async ensureAnnouncementExists(id: number): Promise<Announcement> {
        const announcement = await announcementsRepository.findAnnouncementById(id);
        if (announcement) return announcement;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Ogłoszenie nie istnieje.',
        );
    }
}
