import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { StatusesController } from './statuses.controller.js';

const statusesRouter = Router();
const statusesController = new StatusesController();
const canReadStatuses = requireModule([
    { module: modules.workflowStatuses, level: accessLevels.read },
]);
const canManageStatuses = requireModule([
    { module: modules.workflowStatuses, level: accessLevels.manage },
]);

statusesRouter.get('/', canReadStatuses, statusesController.getStatuses);
statusesRouter.post('/', canManageStatuses, statusesController.createStatus);
statusesRouter.get('/:id', canReadStatuses, statusesController.getStatus);
statusesRouter.patch('/:id', canManageStatuses, statusesController.patchStatus);
statusesRouter.delete('/:id', canManageStatuses, statusesController.deleteStatus);

export default statusesRouter;
