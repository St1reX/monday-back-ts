import { Router } from 'express';
import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { PWPController } from './pwp.controller.js';

const canReadWarehouse = requireModule([
    { module: modules.warehouse, level: accessLevels.read },
]);
const canManageWarehouse = requireModule([
    { module: modules.warehouse, level: accessLevels.manage },
]);

const pwpRouter = Router();
const pwpController = new PWPController();

pwpRouter.get('/', canReadWarehouse, pwpController.listPwp);
pwpRouter.post('/add', canManageWarehouse, pwpController.PWPAdd);
pwpRouter.post('/set', canManageWarehouse, pwpController.PWPSet);
pwpRouter.get('/:operationId', canReadWarehouse, pwpController.getPwp);

export default pwpRouter;
