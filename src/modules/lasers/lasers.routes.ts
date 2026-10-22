import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { LasersController } from './lasers.controller.js';

const canReadLaser = requireModule([
    { module: modules.lasers, level: accessLevels.read },
]);
const canWriteLaser = requireModule([
    { module: modules.lasers, level: accessLevels.write },
]);
const canManageLaser = requireModule([
    { module: modules.lasers, level: accessLevels.manage },
]);

const lasersRouter = Router();
const lasersController = new LasersController();

lasersRouter.get('/:id/orders', canReadLaser, lasersController.getLaserOrders);
lasersRouter.get('/:id/history', canReadLaser, lasersController.getLaserHistory);
lasersRouter.get('/', canReadLaser, lasersController.getLasers);
lasersRouter.get('/:id', canReadLaser, lasersController.getLaser);
lasersRouter.post('/', canWriteLaser, lasersController.addLaser);
lasersRouter.patch('/:id', canWriteLaser, lasersController.patchLaser);
lasersRouter.delete('/:id', canManageLaser, lasersController.deleteLaser);

export default lasersRouter;
