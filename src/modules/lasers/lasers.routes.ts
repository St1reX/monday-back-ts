import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { LasersController } from './lasers.controller.js';

const lasersRouter = Router();
const lasersController = new LasersController();

lasersRouter.get('/', requireAuth, lasersController.getLasers);
lasersRouter.get('/:id', requireAuth, lasersController.getLaser);
lasersRouter.post('/', requireAuth, lasersController.addLaser);
lasersRouter.patch('/:id', requireAuth, lasersController.patchLaser);
lasersRouter.delete('/:id', requireAuth, lasersController.deleteLaser);

export default lasersRouter;
