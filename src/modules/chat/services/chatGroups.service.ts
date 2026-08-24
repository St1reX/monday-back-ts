import { randomUUID } from 'node:crypto';
import type { AppUser } from '../../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { accessLevels, hasRequiredAccessLevel } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import {
    toChatGroupMessageResponse,
    toChatGroupResponse,
} from '../mappers/chat.mapper.js';
import { ChatRepository } from '../repository/chat.repository.js';
import {
    broadcastGroupCreated,
    broadcastGroupDeleted,
    broadcastGroupMessage,
    broadcastGroupUpdated,
} from '../sockets/chatSockets.js';
import type {
    ChatHistoryQuery,
    CreateChatGroupRequest,
    CreateGroupMessageRequest,
    PatchChatGroupRequest,
} from '../types/chat.request.types.js';
import type {
    ChatActionResponse,
    ChatGroupMessageResponse,
    ChatGroupResponse,
    ChatUnreadCountsResponse,
} from '../types/chat.response.types.js';

const chatRepository = new ChatRepository();

export class ChatGroupsService {
    async getGroups(user: AppUser): Promise<ChatGroupResponse[]> {
        const canManageChat = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.chat &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
        const groups = await chatRepository.findGroups({
            userId: user.id,
            canManageChat,
        });

        return groups.map(toChatGroupResponse);
    }

    async createGroup(
        input: CreateChatGroupRequest,
        user: AppUser,
    ): Promise<ChatGroupResponse> {
        await this.ensureUsersExist(input.memberIds);

        const group = await chatRepository.createGroup({
            id: randomUUID(),
            createdById: user.id,
            data: {
                ...input,
                memberIds: [...new Set([...input.memberIds, user.id])],
            },
        });
        const response = toChatGroupResponse(group);

        broadcastGroupCreated(response);

        return response;
    }

    async patchGroup(
        id: string,
        input: PatchChatGroupRequest,
    ): Promise<ChatGroupResponse> {
        await this.ensureGroupExists(id);
        await this.ensureUsersExist(input.memberIds);

        const group = await chatRepository.updateGroup(id, {
            ...input,
            memberIds: [...new Set(input.memberIds)],
        });
        const response = toChatGroupResponse(group);

        broadcastGroupUpdated(response);

        return response;
    }

    async deleteGroup(id: string): Promise<ChatActionResponse> {
        const group = await this.ensureGroupExists(id);
        const response = toChatGroupResponse(group);

        await chatRepository.deleteGroup(id);
        broadcastGroupDeleted(response);

        return { message: 'Chat group successfully deleted.' };
    }

    async getGroupMessages(
        id: string,
        query: ChatHistoryQuery,
        user: AppUser,
    ): Promise<ChatGroupMessageResponse[]> {
        await this.ensureUserCanAccessGroup(id, user);

        const messages = await chatRepository.findGroupMessages({
            groupId: id,
            limit: query.limit,
        });

        return messages.map((message) => toChatGroupMessageResponse(message, user.id));
    }

    async createGroupMessage(
        id: string,
        input: CreateGroupMessageRequest,
        user: AppUser,
    ): Promise<ChatGroupMessageResponse> {
        const group = await this.ensureUserCanAccessGroup(id, user);

        const message = await chatRepository.createGroupMessage({
            groupId: id,
            userId: user.id,
            text: input.text,
        });
        const response = toChatGroupMessageResponse(message, user.id);

        broadcastGroupMessage(response, group.members.map((member) => member.userId));

        return response;
    }

    async markGroupRead(id: string, user: AppUser): Promise<void> {
        await this.ensureUserCanAccessGroup(id, user);
        await chatRepository.markGroupRead(id, user.id);
    }

    async getUnreadCounts(user: AppUser): Promise<ChatUnreadCountsResponse> {
        const messages = await chatRepository.findUnreadGroupMessages(user.id);
        const counts: ChatUnreadCountsResponse = {};

        messages.forEach((message) => {
            counts[message.groupId] = (counts[message.groupId] || 0) + 1;
        });

        return counts;
    }

    async clearGroupHistory(id: string): Promise<ChatActionResponse> {
        await this.ensureGroupExists(id);
        await chatRepository.deleteGroupMessages(id);

        return { message: 'Chat group history successfully cleared.' };
    }

    private async ensureGroupExists(id: string) {
        const group = await chatRepository.findGroupById(id);
        if (group) return group;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Grupa czatu nie istnieje.',
        );
    }

    private async ensureUserCanAccessGroup(id: string, user: AppUser) {
        const group = await this.ensureGroupExists(id);
        const canManageChat = user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.chat &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );

        if (canManageChat || group.members.some((member) => member.userId === user.id)) return group;

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak dostępu do tej grupy czatu.',
        );
    }

    private async ensureUsersExist(userIds: number[]): Promise<void> {
        const uniqueUserIds = [...new Set(userIds)];
        const usersCount = await chatRepository.countUsersByIds(uniqueUserIds);
        if (usersCount === uniqueUserIds.length) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Wybrany użytkownik grupy nie istnieje.',
        );
    }
}
