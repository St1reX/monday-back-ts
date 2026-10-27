import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import type { WorkflowStatus } from '@prisma/client';
import type { StatusResponse } from '../../statuses/types/responses/statuses.response.types.js';
import type {
    ProjectCommentWithUser,
    ProjectWithDetails,
} from '../repository/projects.repository.js';
import type {
    ProjectCommentResponse,
    ProjectResponse,
} from '../types/responses/projects.response.types.js';

export function toProjectResponse(
    project: ProjectWithDetails,
): ProjectResponse {
    return {
        id: project.id,
        title: project.title,
        description: project.description,
        status: toProjectStatusResponse(project.workflowStatus),
        createdBy: project.createdBy,
        creatorName: project.creator?.username || null,
        assignees: project.assignees.map((assignee) => ({
            id: assignee.userId,
            username: assignee.user?.username || null,
            avatar: assignee.user?.avatar || null,
            assignedAt: moment(assignee.assignedAt).toISOString(),
        })),
        comments: project.comments?.map(toProjectCommentResponse),
        createdAt: moment(project.createdAt).toISOString(),
        updatedAt: moment(project.updatedAt).toISOString(),
    };
}

export function toProjectStatusResponse(
    status: WorkflowStatus,
): StatusResponse {
    const response = toStatusResponse(status);

    if (response.code !== 'inprogress') {
        return response;
    }

    return {
        ...response,
        code: 'in_progress',
    };
}

export function toProjectCommentResponse(
    comment: ProjectCommentWithUser,
): ProjectCommentResponse {
    return {
        id: comment.id,
        projectId: comment.projectId,
        userId: comment.userId,
        comment: comment.comment,
        image: comment.image,
        username: comment.user?.username || null,
        avatar: comment.user?.avatar || null,
        createdAt: moment(comment.createdAt).toISOString(),
    };
}
