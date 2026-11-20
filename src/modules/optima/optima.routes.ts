import { Router } from 'express';
import pwpRouter from './pwp/pwp.router.js';
import retailRouter from './retail/retail.router.js';

const optimaRouter = Router();

optimaRouter.use('/pwp', pwpRouter);
optimaRouter.use('/retail', retailRouter);

export default optimaRouter;
