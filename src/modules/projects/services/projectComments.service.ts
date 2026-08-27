import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toProjectCommentResponse } from '../mappers/project.mapper.js';
import { ProjectsRepository } from '../repository/projects.repository.js';
import { ProjectsService } from './projects.service.js';
import {
    broadcastProjectComment,
    broadcastProjectUpdated,
} from '../sockets/projectSockets.js';
import type { AddProjectCommentRequest } from '../types/projects.request.types.js';
import type { ProjectCommentResponse } from '../types/projects.response.types.js';

const projectsRepository = new ProjectsRepository();
const projectsService = new ProjectsService();

export class ProjectCommentsService {
    async addComment(
        projectId: string,
        input: AddProjectCommentRequest,
        imagePath: string | null,
        user: AppUser,
    ): Promise<ProjectCommentResponse> {
        await projectsService.ensureUserCanAccessProject(projectId, user);

        const comment = await projectsRepository.createComment({
            projectId,
            userId: user.id,
            comment: input.comment,
            image: imagePath,
        });
        broadcastProjectComment(projectId, user.id, comment.id);

        return toProjectCommentResponse(comment);
    }

    async getComments(projectId: string, user: AppUser): Promise<ProjectCommentResponse[]> {
        await projectsService.ensureUserCanAccessProject(projectId, user);

        const comments = await projectsRepository.findComments(projectId);

        return comments.map(toProjectCommentResponse);
    }

    async deleteComment(projectId: string, commentId: number, user: AppUser): Promise<void> {
        await projectsService.ensureUserCanAccessProject(projectId, user);

        const comment = await projectsRepository.findCommentById(commentId);
        if (!comment || comment.projectId !== projectId) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Komentarz nie istnieje.',
            );
        }

        if (!projectsService.hasProjectsManageAccess(user) && comment.userId !== user.id) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do usunięcia komentarza.',
            );
        }

        await projectsRepository.deleteComment(commentId);
        await deleteUploadFileByPublicPath(comment.image);
        broadcastProjectUpdated(projectId, user.id);
    }
}
