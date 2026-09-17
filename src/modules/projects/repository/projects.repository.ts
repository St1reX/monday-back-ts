import type { Prisma, ProjectComment, WorkflowStatus } from "@prisma/client";
import { prisma } from "../../../config/prisma.js";
import { projectStatusScope } from "../constants/projects.const.js";
import type {
  CreateProjectRequest,
  GetProjectsQuery,
  PatchProjectRequest,
} from "../types/requests/projects.request.types.js";

const projectInclude = {
  workflowStatus: true,
  creator: {
    select: {
      username: true,
    },
  },
  assignees: {
    include: {
      user: {
        select: {
          username: true,
          avatar: true,
        },
      },
    },
    orderBy: { assignedAt: "asc" },
  },
  comments: {
    include: {
      user: {
        select: {
          username: true,
          avatar: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.ProjectInclude;

export type ProjectWithDetails = Prisma.ProjectGetPayload<{
  include: typeof projectInclude;
}>;

export type ProjectCommentWithUser = ProjectComment & {
  user: {
    username: string;
    avatar: string | null;
  } | null;
};

export class ProjectsRepository {
  async findUsers() {
    return prisma.appUser.findMany({
      orderBy: { username: "asc" },
      select: { id: true, username: true, avatar: true },
    });
  }

  async findStatuses(): Promise<WorkflowStatus[]> {
    return prisma.workflowStatus.findMany({
      where: {
        scope: projectStatusScope,
        active: true,
        departmentId: null,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
  }

  async findStatusByCode(code: string): Promise<WorkflowStatus | null> {
    return prisma.workflowStatus.findFirst({
      where: {
        scope: projectStatusScope,
        code,
        active: true,
        departmentId: null,
      },
    });
  }

  async findDefaultStatus(): Promise<WorkflowStatus | null> {
    return prisma.workflowStatus.findFirst({
      where: {
        scope: projectStatusScope,
        isDefault: true,
        active: true,
        departmentId: null,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
  }

  async findProjects(input: {
    userId: number;
    canManageProjects: boolean;
    query: GetProjectsQuery;
  }): Promise<ProjectWithDetails[]> {
    return prisma.project.findMany({
      where: {
        workflowStatus: {
          code:
            input.query.status && input.query.status !== "all"
              ? input.query.status
              : undefined,
        },
        AND: [
          input.canManageProjects
            ? {}
            : {
                OR: [
                  { createdBy: input.userId },
                  { assignees: { some: { userId: input.userId } } },
                ],
              },
        ],
      },
      include: projectInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  async findProjectById(id: string): Promise<ProjectWithDetails | null> {
    return prisma.project.findUnique({
      where: { id },
      include: projectInclude,
    });
  }

  async userExists(id: number): Promise<boolean> {
    const user = await prisma.appUser.findUnique({
      where: { id },
      select: { id: true },
    });

    return Boolean(user);
  }

  async createProject(input: {
    id: string;
    userId: number;
    statusId: number;
    data: CreateProjectRequest;
  }): Promise<ProjectWithDetails> {
    return prisma.$transaction(async (transaction) => {
      await transaction.project.create({
        data: {
          id: input.id,
          title: input.data.title,
          description: input.data.description || "",
          statusId: input.statusId,
          createdBy: input.userId,
        },
      });

      await transaction.projectRead.create({
        data: { projectId: input.id, userId: input.userId },
      });

      if (input.data.assignees?.length) {
        await transaction.projectAssignee.createMany({
          data: input.data.assignees.map((assigneeId) => ({
            projectId: input.id,
            userId: assigneeId,
            assignedBy: input.userId,
          })),
          skipDuplicates: true,
        });
      }

      return transaction.project.findUniqueOrThrow({
        where: { id: input.id },
        include: projectInclude,
      });
    });
  }

  async updateProject(input: {
    id: string;
    userId: number;
    data: PatchProjectRequest;
    statusId?: number;
  }): Promise<ProjectWithDetails> {
    return prisma.$transaction(async (transaction) => {
      await transaction.project.update({
        where: { id: input.id },
        data: {
          title: input.data.title,
          description: input.data.description,
          statusId: input.statusId,
        },
      });

      await transaction.projectRead.upsert({
        where: {
          projectId_userId: { projectId: input.id, userId: input.userId },
        },
        create: { projectId: input.id, userId: input.userId },
        update: { lastReadAt: new Date() },
      });

      if (input.data.assignees !== undefined) {
        await transaction.projectAssignee.deleteMany({
          where: { projectId: input.id },
        });
        if (input.data.assignees.length) {
          await transaction.projectAssignee.createMany({
            data: input.data.assignees.map((assigneeId) => ({
              projectId: input.id,
              userId: assigneeId,
              assignedBy: input.userId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return transaction.project.findUniqueOrThrow({
        where: { id: input.id },
        include: projectInclude,
      });
    });
  }

  async deleteProject(id: string): Promise<void> {
    await prisma.project.delete({ where: { id } });
  }

  async createComment(input: {
    projectId: string;
    userId: number;
    comment: string;
    image: string | null;
  }): Promise<ProjectCommentWithUser> {
    return prisma.$transaction(async (transaction) => {
      const comment = await transaction.projectComment.create({
        data: input,
        include: {
          user: {
            select: {
              username: true,
              avatar: true,
            },
          },
        },
      });

      await transaction.projectRead.upsert({
        where: {
          projectId_userId: {
            projectId: input.projectId,
            userId: input.userId,
          },
        },
        create: { projectId: input.projectId, userId: input.userId },
        update: { lastReadAt: new Date() },
      });

      return comment;
    });
  }

  async findComments(projectId: string): Promise<ProjectCommentWithUser[]> {
    return prisma.projectComment.findMany({
      where: { projectId },
      include: {
        user: {
          select: {
            username: true,
            avatar: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findCommentById(id: number): Promise<ProjectComment | null> {
    return prisma.projectComment.findUnique({ where: { id } });
  }

  async deleteComment(id: number): Promise<void> {
    await prisma.projectComment.delete({ where: { id } });
  }

  async assignUser(input: {
    projectId: string;
    userId: number;
    assignedBy: number;
  }): Promise<void> {
    await prisma.projectAssignee.upsert({
      where: {
        projectId_userId: { projectId: input.projectId, userId: input.userId },
      },
      create: input,
      update: {},
    });
  }

  async unassignUser(projectId: string, userId: number): Promise<void> {
    await prisma.projectAssignee.deleteMany({
      where: { projectId, userId },
    });
  }

  async markProjectAsRead(projectId: string, userId: number): Promise<void> {
    await prisma.projectRead.upsert({
      where: { projectId_userId: { projectId, userId } },
      create: { projectId, userId },
      update: { lastReadAt: new Date() },
    });
  }

  async findUnreadCounts(
    projectIds: string[],
    userId: number,
  ): Promise<Record<string, number>> {
    if (projectIds.length === 0) return {};

    const reads = await prisma.projectRead.findMany({
      where: { userId, projectId: { in: projectIds } },
      select: { projectId: true, lastReadAt: true },
    });
    const readMap = new Map(
      reads.map((read) => [read.projectId, read.lastReadAt]),
    );
    const unreadCounts: Record<string, number> = {};

    await Promise.all(
      projectIds.map(async (projectId) => {
        const count = await prisma.projectComment.count({
          where: {
            projectId,
            userId: { not: userId },
            createdAt: { gt: readMap.get(projectId) || new Date(0) },
          },
        });

        if (count > 0) unreadCounts[projectId] = count;
      }),
    );

    return unreadCounts;
  }
}
