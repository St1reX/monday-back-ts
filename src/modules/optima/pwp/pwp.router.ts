import { Router } from 'express';
import { requireModule } from '../../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../../shared/constants/accessLevels.js';
import { modules } from '../../../shared/constants/modules.js';
import { PWPController } from './pwp.controller.js';

const canReadProducts = requireModule([
    { module: modules.products, level: accessLevels.read },
]);
const canManageProducts = requireModule([
    { module: modules.products, level: accessLevels.manage },
]);

const pwpRouter = Router();
const pwpController = new PWPController();

pwpRouter.get('/', canReadProducts, pwpController.listPwp);
pwpRouter.post('/add', canManageProducts, pwpController.PWPAdd);
pwpRouter.post('/set', canManageProducts, pwpController.PWPSet);
pwpRouter.get('/:operationId', canReadProducts, pwpController.getPwp);

export default pwpRouter;
