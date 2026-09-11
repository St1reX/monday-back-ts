import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { PermissionsController } from './permissions.controller.js';

const canManageUsersAccess = requireModule([
    { module: modules.adminUsers, level: accessLevels.manage },
]);

const permissionsRouter = Router();
const permissionsController = new PermissionsController();

permissionsRouter.get('/modules', canManageUsersAccess, permissionsController.getModules);
permissionsRouter.get('/modules/:id', canManageUsersAccess, permissionsController.getModule);
permissionsRouter.post('/modules', canManageUsersAccess, permissionsController.addModule);
permissionsRouter.patch('/modules/:id', canManageUsersAccess, permissionsController.patchModule);
permissionsRouter.delete('/modules/:id', canManageUsersAccess, permissionsController.deleteModule);
permissionsRouter.get('/access-options', canManageUsersAccess, permissionsController.getAccessOptions);
permissionsRouter.get('/users', canManageUsersAccess, permissionsController.getUsers);
permissionsRouter.post('/users', canManageUsersAccess, permissionsController.addUser);
permissionsRouter.patch('/users/:id', canManageUsersAccess, permissionsController.patchUser);
permissionsRouter.patch('/users/:id/password', canManageUsersAccess, permissionsController.patchUserPassword);
permissionsRouter.delete('/users/:id', canManageUsersAccess, permissionsController.deleteUser);

export default permissionsRouter;
