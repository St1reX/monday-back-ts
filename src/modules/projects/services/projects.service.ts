import { ProjectsRepository } from "../repository/projects.repository.js";
import { toProjectStatusResponse } from "../mappers/project.mapper.js";
import type { ProjectUserResponse } from "../types/projects.response.types.js";
import type { StatusResponse } from "../../statuses/types/statuses.response.types.js";

const projectsRepository = new ProjectsRepository();

export class ProjectsService {
  async getUsers(): Promise<ProjectUserResponse[]> {
    return projectsRepository.findUsers();
  }

  async getStatuses(): Promise<StatusResponse[]> {
    const statuses = await projectsRepository.findStatuses();

    const normalizedStatuses = new Map<string, StatusResponse>();

    statuses.map(toProjectStatusResponse).forEach((status) => {
      const normalizedCode = status.code;

      if (!normalizedStatuses.has(normalizedCode)) {
        normalizedStatuses.set(normalizedCode, {
          ...status,
          code: normalizedCode,
        });
      }
    });

    return [...normalizedStatuses.values()];
  }
}
