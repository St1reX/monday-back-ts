import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { DriversController } from './drivers.controller.js';

const canManageDrivers = requireModule([
    { module: modules.drivers, level: accessLevels.manage },
]);

const driversRouter = Router();
const driversController = new DriversController();

// Triggers configure department automation; drivers:write cannot access them.
driversRouter.get('/triggers', canManageDrivers, driversController.getTriggers);
driversRouter.get('/triggers/:id', canManageDrivers, driversController.getTrigger);
driversRouter.post('/triggers', canManageDrivers, driversController.addTrigger);
driversRouter.patch('/triggers/:id', canManageDrivers, driversController.patchTrigger);
driversRouter.delete('/triggers/:id', canManageDrivers, driversController.deleteTrigger);

export default driversRouter;
