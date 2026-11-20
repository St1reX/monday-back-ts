import { Router } from 'express';
import pwpRouter from './pwp/pwp.router.js';

const optimaRouter = Router();

optimaRouter.use('/pwp', pwpRouter);

export default optimaRouter;
