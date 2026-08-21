import type { AppUser } from '../../../types/appUser.types.js';
import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import {
    toProjectCategoryResponse,
} from '../mappers/project.mapper.js';
import { ProjectsRepository } from '../repository/projects.repository.js';
import type {
    ProjectCategoryResponse,
    ProjectUserResponse,
} from '../types/projects.response.types.js';
import type { StatusResponse } from '../../statuses/types/statuses.response.types.js';

const projectsRepository = new ProjectsRepository();

export class ProjectsService {
    async getUsers(): Promise<ProjectUserResponse[]> {
        return projectsRepository.findUsers();
    }

    async getCategories(user: AppUser): Promise<ProjectCategoryResponse[]> {
        const categories = await projectsRepository.findCategories(user.id);

        return categories.map(toProjectCategoryResponse);
    }

    async getStatuses(): Promise<StatusResponse[]> {
        const statuses = await projectsRepository.findStatuses();

        return statuses.map(toStatusResponse);
    }
}
