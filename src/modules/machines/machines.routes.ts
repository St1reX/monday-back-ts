import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { MachinesController } from './machines.controller.js';

const canReadMachine = requireModule([
    { module: modules.drivers, level: accessLevels.read },
    { module: modules.materialInventory, level: accessLevels.read },
    { module: modules.lasers, level: accessLevels.read },
]);
const canReadLaser = requireModule([
    { module: modules.lasers, level: accessLevels.read },
]);
const canWriteMachine = requireModule([
    { module: modules.lasers, level: accessLevels.write },
]);
const canManageMachine = requireModule([
    { module: modules.lasers, level: accessLevels.manage },
]);

const machinesRouter = Router();
const machinesController = new MachinesController();

machinesRouter.get('/:id/orders', canReadLaser, machinesController.getLaserOrders);
machinesRouter.get('/:id/history', canReadLaser, machinesController.getLaserHistory);
machinesRouter.get('/', canReadMachine, machinesController.getMachines);
machinesRouter.get('/:id', canReadMachine, machinesController.getMachine);
machinesRouter.post('/', canWriteMachine, machinesController.addMachine);
machinesRouter.patch('/:id', canWriteMachine, machinesController.patchMachine);
machinesRouter.delete('/:id', canManageMachine, machinesController.deleteMachine);

export default machinesRouter;
