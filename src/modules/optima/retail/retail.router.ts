import { Router } from 'express';
import { RetailController } from './retail.controller.js';
import { requireRetailToken } from './middleware/retail.middleware.js';

const retailRouter = Router();
const retailController = new RetailController();

retailRouter.head('/', requireRetailToken, retailController.subtractStock);

export default retailRouter;
