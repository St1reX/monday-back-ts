import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ProjectCommentsController } from './controllers/projectComments.controller.js';
import { ProjectsController } from './controllers/projects.controller.js';
import { projectCommentImageUpload } from './uploads/projects.upload.js';

const canReadProjects = requireModule([{ module: modules.projects, level: accessLevels.read }]);
const canWriteProjects = requireModule([{ module: modules.projects, level: accessLevels.write }]);

const projectsRouter = Router();
const projectsController = new ProjectsController();
const projectCommentsController = new ProjectCommentsController();

projectsRouter.get('/users', canReadProjects, projectsController.getUsers);
projectsRouter.get('/statuses', canReadProjects, projectsController.getStatuses);
projectsRouter.get('/unread-counts', canReadProjects, projectsController.getUnreadCounts);
projectsRouter.get('/', canReadProjects, projectsController.getProjects);
projectsRouter.post('/', canWriteProjects, projectsController.createProject);

projectsRouter.post(
    '/:id/comments',
    canWriteProjects,
    projectCommentImageUpload.single('image'),
    projectCommentsController.addComment,
);
projectsRouter.get('/:id/comments', canReadProjects, projectCommentsController.getComments);
projectsRouter.delete(
    '/:id/comments/:commentId',
    canWriteProjects,
    projectCommentsController.deleteComment,
);

projectsRouter.post('/:id/assign', canWriteProjects, projectsController.assignUser);
projectsRouter.delete(
    '/:id/assign/:userId',
    canWriteProjects,
    projectsController.unassignUser,
);
projectsRouter.post('/:id/read', canReadProjects, projectsController.markProjectAsRead);
projectsRouter.get('/:id', canReadProjects, projectsController.getProject);
projectsRouter.patch('/:id', canWriteProjects, projectsController.patchProject);
projectsRouter.delete('/:id', canWriteProjects, projectsController.deleteProject);

export default projectsRouter;
