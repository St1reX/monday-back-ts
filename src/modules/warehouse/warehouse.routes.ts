import { mountRouter } from '../../shared/utils/application/loadRoutes.js';
import { Router } from 'express';
import warehouseItemsRouter from './routes/warehouseItems.router.js';
import warehouseOrdersRouter from './routes/warehouseOrders.router.js';
import packageRouter from '../package/routes/package.router.js';
import warehousePalletsRouter from './routes/warehousePallets.router.js';
import warehousePublicRouter from './routes/warehousePublic.router.js';

const warehouseRouter = Router();

mountRouter(warehouseRouter, '/public', warehousePublicRouter);
mountRouter(warehouseRouter, '/orders/:id/packages', packageRouter);
mountRouter(warehouseRouter, '/orders/:id/pallets', warehousePalletsRouter);
mountRouter(warehouseRouter, '/orders/:id/items', warehouseItemsRouter);
mountRouter(warehouseRouter, '/orders', warehouseOrdersRouter);

export default warehouseRouter;
