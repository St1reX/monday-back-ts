import { Router } from 'express';
import { requireAuth } from '../../middleware/auth/auth.middleware.js';
import { MaterialInventoryController } from './materialInventory.controller.js';

const materialInventoryRouter = Router();
const materialInventoryController = new MaterialInventoryController();

materialInventoryRouter.get('/rolls', requireAuth, materialInventoryController.getRolls);
materialInventoryRouter.post('/rolls', requireAuth, materialInventoryController.addRoll);
materialInventoryRouter.patch('/rolls/:id', requireAuth, materialInventoryController.patchRoll);
materialInventoryRouter.delete('/rolls/:id', requireAuth, materialInventoryController.deleteRoll);
materialInventoryRouter.post('/rolls/:id/install', requireAuth, materialInventoryController.installRoll);

export default materialInventoryRouter;
