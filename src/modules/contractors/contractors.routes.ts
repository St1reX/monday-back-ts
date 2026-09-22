import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ContractorsController } from './contractors.controller.js';
import { contractorPhotoUpload } from './uploads/contractors.upload.js';

const contractorsRouter = Router();
const contractorsController = new ContractorsController();
const canReadContractors = requireModule([
    { module: modules.orders, level: accessLevels.read },
]);
const canWriteContractors = requireModule([
    { module: modules.orders, level: accessLevels.write },
]);
const canManageContractors = requireModule([
    { module: modules.orders, level: accessLevels.manage },
]);

contractorsRouter.get('/', canReadContractors, contractorsController.getContractors);
contractorsRouter.get('/couriers', canReadContractors, contractorsController.getCourierOptions);
contractorsRouter.get('/:id', canReadContractors, contractorsController.getContractor);
contractorsRouter.post(
    '/',
    canWriteContractors,
    contractorPhotoUpload.single('photo'),
    contractorsController.addContractor,
);
contractorsRouter.patch(
    '/:id',
    canWriteContractors,
    contractorPhotoUpload.single('photo'),
    contractorsController.patchContractor,
);
contractorsRouter.delete('/:id', canManageContractors, contractorsController.deleteContractor);

export default contractorsRouter;
