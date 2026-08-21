import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { StatusesController } from './statuses.controller.js';

const statusesRouter = Router();
const statusesController = new StatusesController();

statusesRouter.get('/', requireAuth, statusesController.getStatuses);
statusesRouter.get('/:id', requireAuth, statusesController.getStatus);
statusesRouter.post('/', requireAuth, statusesController.addStatus);
statusesRouter.patch('/:id', requireAuth, statusesController.patchStatus);
statusesRouter.delete('/:id', requireAuth, statusesController.deleteStatus);

export default statusesRouter;
