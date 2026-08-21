import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { ContractorsController } from './contractors.controller.js';

const contractorsRouter = Router();
const contractorsController = new ContractorsController();

contractorsRouter.get('/', requireAuth, contractorsController.getContractors);
contractorsRouter.get('/:id', requireAuth, contractorsController.getContractor);
contractorsRouter.post('/', requireAuth, contractorsController.addContractor);
contractorsRouter.patch('/:id', requireAuth, contractorsController.patchContractor);
contractorsRouter.delete('/:id', requireAuth, contractorsController.deleteContractor);

export default contractorsRouter;
