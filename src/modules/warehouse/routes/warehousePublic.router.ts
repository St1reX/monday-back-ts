import { Router } from 'express';
import { WarehousePublicController } from '../controllers/warehousePublic.controller.js';

const warehousePublicRouter = Router();
const warehousePublicController = new WarehousePublicController();

warehousePublicRouter.get('/orders/:publicToken', warehousePublicController.getOrder);

export default warehousePublicRouter;
