import { Router } from 'express';
import { getLive, getReady, getStatus } from './health.controller.js';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';

const isAdmin = requireModule([
    { module: modules.administration, level: accessLevels.manage },
]);

const healthRouter = Router();

healthRouter.get('/live', getLive);
healthRouter.get('/ready', getReady);
healthRouter.get('/status', isAdmin, getStatus);

export default healthRouter;
