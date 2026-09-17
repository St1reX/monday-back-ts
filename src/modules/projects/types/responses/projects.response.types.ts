import type { StatusResponse } from "../../../statuses/types/responses/statuses.response.types.js";

export type ProjectUserResponse = {
  id: number;
  username: string;
  avatar: string | null;
};

export type ProjectAssigneeResponse = {
  id: number;
  username: string | null;
  avatar: string | null;
  assignedAt?: string;
};

export type ProjectCommentResponse = {
  id: number;
  projectId: string;
  userId: number;
  comment: string;
  image: string | null;
  username: string | null;
  avatar: string | null;
  createdAt: string;
};

export type ProjectResponse = {
  id: string;
  title: string;
  description: string | null;
  status: StatusResponse;
  createdBy: number;
  creatorName: string | null;
  assignees: ProjectAssigneeResponse[];
  comments?: ProjectCommentResponse[];
  createdAt: string;
  updatedAt: string;
};

export type ProjectUnreadCountsResponse = Record<string, number>;

export type ProjectActionResponse = {
  message: string;
};

export type CreateProjectResponse = {
  id: string;
};
