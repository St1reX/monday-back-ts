import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { ContractorsController } from './contractors.controller.js';
import { contractorPhotoUpload } from './uploads/contractors.upload.js';

const contractorsRouter = Router();
const contractorsController = new ContractorsController();

contractorsRouter.get('/', requireAuth, contractorsController.getContractors);
contractorsRouter.get('/couriers', requireAuth, contractorsController.getCourierOptions);
contractorsRouter.get('/:id', requireAuth, contractorsController.getContractor);
contractorsRouter.post(
    '/',
    requireAuth,
    contractorPhotoUpload.single('photo'),
    contractorsController.addContractor,
);
contractorsRouter.patch(
    '/:id',
    requireAuth,
    contractorPhotoUpload.single('photo'),
    contractorsController.patchContractor,
);
contractorsRouter.delete('/:id', requireAuth, contractorsController.deleteContractor);

export default contractorsRouter;
