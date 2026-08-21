import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import type {
    ProjectCategoryWithUser,
    ProjectCommentWithUser,
    ProjectTaskWithDetails,
} from '../repository/projects.repository.js';
import type {
    ProjectCategoryResponse,
    ProjectCommentResponse,
    ProjectTaskResponse,
} from '../types/projects.response.types.js';

export function toProjectCategoryResponse(category: ProjectCategoryWithUser): ProjectCategoryResponse {
    return {
        id: category.id,
        name: category.name,
        icon: category.icon,
        userId: category.userId,
        creatorName: category.user?.username || null,
        createdAt: category.createdAt.toISOString(),
    };
}

export function toProjectTaskResponse(task: ProjectTaskWithDetails): ProjectTaskResponse {
    return {
        id: task.id,
        title: task.title,
        description: task.description,
        categoryId: task.categoryId,
        status: toStatusResponse(task.workflowStatus),
        createdBy: task.createdBy,
        creatorName: task.creator?.username || null,
        categoryName: task.category?.name || null,
        categoryIcon: task.category?.icon || null,
        assignees: task.assignees.map((assignee) => ({
            id: assignee.userId,
            username: assignee.user?.username || null,
            avatar: assignee.user?.avatar || null,
            assignedAt: assignee.assignedAt.toISOString(),
        })),
        comments: task.comments?.map(toProjectCommentResponse),
        createdAt: task.createdAt.toISOString(),
        updatedAt: task.updatedAt.toISOString(),
    };
}

export function toProjectCommentResponse(comment: ProjectCommentWithUser): ProjectCommentResponse {
    return {
        id: comment.id,
        taskId: comment.taskId,
        userId: comment.userId,
        comment: comment.comment,
        image: comment.image,
        username: comment.user?.username || null,
        avatar: comment.user?.avatar || null,
        createdAt: comment.createdAt.toISOString(),
    };
}
