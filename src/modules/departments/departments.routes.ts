import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { DepartmentsController } from './departments.controller.js';
import { requireAuth } from '../../middleware/auth/auth.middleware.ts';

const departmentsRouter = Router();
const departmentsController = new DepartmentsController();
const canReadDepartments = requireModule([
    { module: modules.departments, level: accessLevels.read },
]);
const canManageDepartments = requireModule([
    { module: modules.departments, level: accessLevels.manage },
]);
const canManageAdminUsers = requireModule([
    { module: modules.administration, level: accessLevels.manage },
]);

departmentsRouter.get('/admin-settings', canManageAdminUsers, departmentsController.getDepartmentSettings);
departmentsRouter.patch('/:id/settings', canManageAdminUsers, departmentsController.patchDepartmentSettings);
departmentsRouter.get('/', requireAuth, departmentsController.getDepartments);
departmentsRouter.get('/:id', canReadDepartments, departmentsController.getDepartment);
departmentsRouter.post('/', canManageDepartments, departmentsController.addDepartment);
departmentsRouter.patch('/:id', canManageDepartments, departmentsController.patchDepartment);
departmentsRouter.delete('/:id', canManageDepartments, departmentsController.deleteDepartment);

export default departmentsRouter;
