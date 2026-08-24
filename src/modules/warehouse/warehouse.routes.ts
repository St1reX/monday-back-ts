import { Router } from 'express';
import warehouseItemsRouter from './routes/warehouseItems.router.js';
import warehouseOrdersRouter from './routes/warehouseOrders.router.js';
import warehousePackagesRouter from './routes/warehousePackages.router.js';
import warehousePalletsRouter from './routes/warehousePallets.router.js';
import warehousePublicRouter from './routes/warehousePublic.router.js';

const warehouseRouter = Router();

warehouseRouter.use('/public', warehousePublicRouter);
warehouseRouter.use('/orders/:id/packages', warehousePackagesRouter);
warehouseRouter.use('/orders/:id/pallets', warehousePalletsRouter);
warehouseRouter.use('/orders/:id/items', warehouseItemsRouter);
warehouseRouter.use('/orders', warehouseOrdersRouter);

export default warehouseRouter;
