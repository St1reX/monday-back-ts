import { toStatusResponse } from "../../statuses/mappers/status.mapper.js";
import type { WorkflowStatus } from "@prisma/client";
import type { StatusResponse } from "../../statuses/types/statuses.response.types.js";
import type {
  ProjectCommentWithUser,
  ProjectTaskWithDetails,
} from "../repository/projects.repository.js";
import type {
  ProjectCommentResponse,
  ProjectTaskResponse,
} from "../types/projects.response.types.js";

export function toProjectTaskResponse(
  task: ProjectTaskWithDetails,
): ProjectTaskResponse {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: toProjectStatusResponse(task.workflowStatus),
    createdBy: task.createdBy,
    creatorName: task.creator?.username || null,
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

export function toProjectStatusResponse(
  status: WorkflowStatus,
): StatusResponse {
  const response = toStatusResponse(status);

  if (response.code !== "inprogress") {
    return response;
  }

  return {
    ...response,
    code: "in_progress",
  };
}

export function toProjectCommentResponse(
  comment: ProjectCommentWithUser,
): ProjectCommentResponse {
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
