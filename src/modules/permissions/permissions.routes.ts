import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { PermissionsController } from './permissions.controller.js';

const canManageUsersAccess = requireModule([
    { module: modules.adminUsers, level: accessLevels.manage },
]);

const permissionsRouter = Router();
const permissionsController = new PermissionsController();

permissionsRouter.get('/modules', requireAuth, permissionsController.getModules);
permissionsRouter.get('/modules/:id', requireAuth, permissionsController.getModule);
permissionsRouter.post('/modules', canManageUsersAccess, permissionsController.addModule);
permissionsRouter.patch('/modules/:id', canManageUsersAccess, permissionsController.patchModule);
permissionsRouter.delete('/modules/:id', canManageUsersAccess, permissionsController.deleteModule);

export default permissionsRouter;
