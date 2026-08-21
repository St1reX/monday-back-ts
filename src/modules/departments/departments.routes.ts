import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { DepartmentsController } from './departments.controller.js';

const departmentsRouter = Router();
const departmentsController = new DepartmentsController();

departmentsRouter.get('/', requireAuth, departmentsController.getDepartments);
departmentsRouter.get('/:id', requireAuth, departmentsController.getDepartment);
departmentsRouter.post('/', requireAuth, departmentsController.addDepartment);
departmentsRouter.patch('/:id', requireAuth, departmentsController.patchDepartment);
departmentsRouter.delete('/:id', requireAuth, departmentsController.deleteDepartment);

export default departmentsRouter;
