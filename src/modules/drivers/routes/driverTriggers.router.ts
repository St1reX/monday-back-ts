import { Router } from 'express';
import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { DriverTriggersController } from '../controllers/driverTriggers.controller.js';

const canManageDrivers = requireModule([{ module: modules.drivers, level: accessLevels.manage }]);

const driverTriggersRouter = Router();
const driverTriggersController = new DriverTriggersController();

driverTriggersRouter.get('/', canManageDrivers, driverTriggersController.getTriggers);
driverTriggersRouter.get('/:id', canManageDrivers, driverTriggersController.getTrigger);
driverTriggersRouter.post('/', canManageDrivers, driverTriggersController.addTrigger);
driverTriggersRouter.patch('/:id', canManageDrivers, driverTriggersController.patchTrigger);
driverTriggersRouter.delete('/:id', canManageDrivers, driverTriggersController.deleteTrigger);

export default driverTriggersRouter;
