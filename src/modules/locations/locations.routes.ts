import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { LocationsController } from './locations.controller.js';

const canReadLocations = requireModule([
    { module: modules.locations, level: accessLevels.read },
]);
const canWriteLocations = requireModule([
    { module: modules.locations, level: accessLevels.write },
]);
const canManageLocations = requireModule([
    { module: modules.locations, level: accessLevels.manage },
]);

const locationsRouter = Router();
const locationsController = new LocationsController();

locationsRouter.get('/warehouses', canReadLocations, locationsController.getWarehouses);
locationsRouter.get('/warehouses/:id', canReadLocations, locationsController.getWarehouse);
locationsRouter.post('/warehouses', canWriteLocations, locationsController.addWarehouse);
locationsRouter.patch('/warehouses/:id', canWriteLocations, locationsController.patchWarehouse);
locationsRouter.delete('/warehouses/:id', canManageLocations, locationsController.deleteWarehouse);

locationsRouter.get('/production-sites', canReadLocations, locationsController.getProductionSites);
locationsRouter.get('/production-sites/:id', canReadLocations, locationsController.getProductionSite);
locationsRouter.post('/production-sites', canWriteLocations, locationsController.addProductionSite);
locationsRouter.patch('/production-sites/:id', canWriteLocations, locationsController.patchProductionSite);
locationsRouter.delete('/production-sites/:id', canManageLocations, locationsController.deleteProductionSite);

export default locationsRouter;
