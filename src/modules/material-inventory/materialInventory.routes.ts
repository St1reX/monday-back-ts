import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { MaterialInventoryController } from './materialInventory.controller.js';
import { materialRollDocumentUpload } from './uploads/materialInventory.upload.js';

const materialInventoryRouter = Router();
const materialInventoryController = new MaterialInventoryController();
const canReadMaterialInventory = requireModule([
    { module: modules.materialInventory, level: accessLevels.read },
]);
const canWriteMaterialInventory = requireModule([
    { module: modules.materialInventory, level: accessLevels.write },
]);
const canManageMaterialInventory = requireModule([
    { module: modules.materialInventory, level: accessLevels.manage },
]);

materialInventoryRouter.get('/rolls', canReadMaterialInventory, materialInventoryController.getRolls);
materialInventoryRouter.post('/rolls', canWriteMaterialInventory, materialInventoryController.addRoll);
materialInventoryRouter.patch('/rolls/:id', canWriteMaterialInventory, materialInventoryController.patchRoll);
materialInventoryRouter.delete('/rolls/:id', canManageMaterialInventory, materialInventoryController.deleteRoll);
materialInventoryRouter.post('/rolls/:id/archive', canWriteMaterialInventory, materialInventoryController.archiveRoll);
materialInventoryRouter.post('/rolls/:id/unarchive', canWriteMaterialInventory, materialInventoryController.unarchiveRoll);
materialInventoryRouter.post(
    '/rolls/:id/document',
    canWriteMaterialInventory,
    materialRollDocumentUpload.single('document'),
    materialInventoryController.uploadDocument,
);
materialInventoryRouter.delete(
    '/rolls/:id/document',
    canWriteMaterialInventory,
    materialInventoryController.deleteDocument,
);
materialInventoryRouter.post('/rolls/:id/install', canWriteMaterialInventory, materialInventoryController.installRoll);

export default materialInventoryRouter;
