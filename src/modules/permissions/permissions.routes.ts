import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { PermissionsController } from './permissions.controller.js';

const permissionsRouter = Router();
const permissionsController = new PermissionsController();
const manageUsersAccess = requireModule([
    { module: modules.adminUsers, level: accessLevels.manage },
]);

permissionsRouter.get('/modules', requireAuth, permissionsController.getModules);
permissionsRouter.get('/modules/:id', requireAuth, permissionsController.getModule);
permissionsRouter.post('/modules', manageUsersAccess, permissionsController.addModule);
permissionsRouter.patch('/modules/:id', manageUsersAccess, permissionsController.patchModule);
permissionsRouter.delete('/modules/:id', manageUsersAccess, permissionsController.deleteModule);

export default permissionsRouter;
