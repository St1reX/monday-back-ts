import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ProjectCommentsController } from './controllers/projectComments.controller.js';
import { ProjectTasksController } from './controllers/projectTasks.controller.js';
import { ProjectsController } from './controllers/projects.controller.js';
import { projectCommentImageUpload } from './uploads/projects.upload.js';

const canReadProjects = requireModule([
    { module: modules.projects, level: accessLevels.read },
]);
const canWriteProjects = requireModule([
    { module: modules.projects, level: accessLevels.write },
]);

const projectsRouter = Router();
const projectsController = new ProjectsController();
const projectTasksController = new ProjectTasksController();
const projectCommentsController = new ProjectCommentsController();

projectsRouter.get('/users', canReadProjects, projectsController.getUsers);
projectsRouter.get('/categories', canReadProjects, projectsController.getCategories);

projectsRouter.get('/task-statuses', canReadProjects, projectsController.getStatuses);
projectsRouter.get('/tasks', canReadProjects, projectTasksController.getTasks);
projectsRouter.get('/tasks/unread-counts', canReadProjects, projectTasksController.getUnreadCounts);
projectsRouter.get('/tasks/:id', canReadProjects, projectTasksController.getTask);
projectsRouter.post('/tasks', canWriteProjects, projectTasksController.createTask);
projectsRouter.patch('/tasks/:id', canWriteProjects, projectTasksController.patchTask);
projectsRouter.delete('/tasks/:id', canWriteProjects, projectTasksController.deleteTask);

projectsRouter.post(
    '/tasks/:id/comments',
    canWriteProjects,
    projectCommentImageUpload.single('image'),
    projectCommentsController.addComment,
);
projectsRouter.get('/tasks/:id/comments', canReadProjects, projectCommentsController.getComments);
projectsRouter.delete(
    '/tasks/:id/comments/:commentId',
    canWriteProjects,
    projectCommentsController.deleteComment,
);

projectsRouter.post('/tasks/:id/assign', canWriteProjects, projectTasksController.assignUser);
projectsRouter.delete('/tasks/:id/assign/:userId', canWriteProjects, projectTasksController.unassignUser);
projectsRouter.post('/tasks/:id/read', canReadProjects, projectTasksController.markTaskAsRead);

export default projectsRouter;
