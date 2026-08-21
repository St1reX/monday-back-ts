import type { NextFunction, Request, Response } from 'express';
import {
    deleteUploadedFile,
    toUploadPublicPath,
} from '../../../config/multer.js';
import {
    addProjectCommentSchema,
    projectTaskCommentIdSchema,
    projectTaskIdSchema,
} from '../schemas/projects.schema.js';
import { ProjectCommentsService } from '../services/projectComments.service.js';
import type {
    ProjectActionResponse,
    ProjectCommentResponse,
} from '../types/projects.response.types.js';

const projectCommentsService = new ProjectCommentsService();

export class ProjectCommentsController {
    async addComment(req: Request, res: Response<ProjectCommentResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);
            const input = addProjectCommentSchema.parse(req.body);
            const imagePath = req.file ? toUploadPublicPath(req.file.path) : null;
            const comment = await projectCommentsService.addComment(params.id, input, imagePath, req.session.user!);

            res.status(201).json(comment);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }

    async getComments(req: Request, res: Response<ProjectCommentResponse[]>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.parse(req.params);
            const comments = await projectCommentsService.getComments(params.id, req.session.user!);

            res.json(comments);
        } catch (error) {
            next(error);
        }
    }

    async deleteComment(req: Request, res: Response<ProjectActionResponse>, next: NextFunction): Promise<void> {
        try {
            const params = projectTaskIdSchema.merge(projectTaskCommentIdSchema).parse(req.params);

            await projectCommentsService.deleteComment(params.id, params.commentId, req.session.user!);

            res.json({ message: 'Comment successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
