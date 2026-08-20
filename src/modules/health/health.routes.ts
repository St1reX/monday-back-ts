import { Router } from 'express';
import { getLive, getReady } from './health.controller.js';

const healthRouter = Router();

healthRouter.get('/live', getLive);
healthRouter.get('/ready', getReady);

export default healthRouter;
