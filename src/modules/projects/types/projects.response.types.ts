import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';

export type ProjectUserResponse = {
    id: number;
    username: string;
    avatar: string | null;
};

export type ProjectCategoryResponse = {
    id: string;
    name: string;
    icon: string | null;
    userId: number | null;
    creatorName: string | null;
    createdAt: string;
};

export type ProjectAssigneeResponse = {
    id: number;
    username: string | null;
    avatar: string | null;
    assignedAt?: string;
};

export type ProjectCommentResponse = {
    id: number;
    taskId: string;
    userId: number;
    comment: string;
    image: string | null;
    username: string | null;
    avatar: string | null;
    createdAt: string;
};

export type ProjectTaskResponse = {
    id: string;
    title: string;
    description: string | null;
    categoryId: string | null;
    status: StatusResponse;
    createdBy: number;
    creatorName: string | null;
    categoryName: string | null;
    categoryIcon: string | null;
    assignees: ProjectAssigneeResponse[];
    comments?: ProjectCommentResponse[];
    createdAt: string;
    updatedAt: string;
};

export type ProjectUnreadCountsResponse = Record<string, number>;

export type ProjectActionResponse = {
    message: string;
};

export type CreateProjectTaskResponse = {
    id: string;
};
