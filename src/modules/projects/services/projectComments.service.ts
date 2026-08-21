import { deleteUploadFileByPublicPath } from '../../../config/multer.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toProjectCommentResponse } from '../mappers/project.mapper.js';
import { ProjectsRepository } from '../repository/projects.repository.js';
import { ProjectTasksService } from './projectTasks.service.js';
import {
    broadcastProjectTaskComment,
    broadcastProjectTaskUpdated,
} from '../sockets/projectSockets.js';
import type { AddProjectCommentRequest } from '../types/projects.request.types.js';
import type { ProjectCommentResponse } from '../types/projects.response.types.js';

const projectsRepository = new ProjectsRepository();
const projectTasksService = new ProjectTasksService();

export class ProjectCommentsService {
    async addComment(
        taskId: string,
        input: AddProjectCommentRequest,
        imagePath: string | null,
        user: AppUser,
    ): Promise<ProjectCommentResponse> {
        await projectTasksService.ensureUserCanAccessTask(taskId, user);

        const comment = await projectsRepository.createComment({
            taskId,
            userId: user.id,
            comment: input.comment,
            image: imagePath,
        });
        broadcastProjectTaskComment(taskId, user.id, comment.id);

        return toProjectCommentResponse(comment);
    }

    async getComments(taskId: string, user: AppUser): Promise<ProjectCommentResponse[]> {
        await projectTasksService.ensureUserCanAccessTask(taskId, user);

        const comments = await projectsRepository.findComments(taskId);

        return comments.map(toProjectCommentResponse);
    }

    async deleteComment(taskId: string, commentId: number, user: AppUser): Promise<void> {
        await projectTasksService.ensureUserCanAccessTask(taskId, user);

        const comment = await projectsRepository.findCommentById(commentId);
        if (!comment || comment.taskId !== taskId) {
            throw new AppError(
                ErrorNames.RESOURCE_NOT_FOUND,
                404,
                'Komentarz nie istnieje.',
            );
        }

        if (!projectTasksService.canManageProjects(user) && comment.userId !== user.id) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do usunięcia komentarza.',
            );
        }

        await projectsRepository.deleteComment(commentId);
        await deleteUploadFileByPublicPath(comment.image);
        broadcastProjectTaskUpdated(taskId, user.id);
    }
}
