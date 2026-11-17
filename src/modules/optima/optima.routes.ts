import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { OptimaController } from './optima.controller.js';

const canManageProducts = requireModule([
    { module: modules.products, level: accessLevels.manage },
]);

const optimaRouter = Router();
const optimaController = new OptimaController();

optimaRouter.post('/pwp/add', canManageProducts, optimaController.PWPAdd);
optimaRouter.post('/pwp/set', canManageProducts, optimaController.PWPSet);

export default optimaRouter;
