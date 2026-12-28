import { mountRouter } from '../../shared/utils/application/loadRoutes.js';
import { Router } from 'express';
import pwpRouter from './pwp/pwp.router.js';
import retailRouter from './retail/retail.router.js';

const optimaRouter = Router();

mountRouter(optimaRouter, '/pwp', pwpRouter);
mountRouter(optimaRouter, '/retail', retailRouter);

export default optimaRouter;
