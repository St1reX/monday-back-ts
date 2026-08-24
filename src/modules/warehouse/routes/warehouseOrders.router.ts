import { Router } from 'express';
import { WarehousePalletsController } from '../../pallets/controllers/warehousePallets.controller.js';
import { WarehouseOrdersController } from '../controllers/warehouseOrders.controller.js';
import { canReadWarehouse, canWriteWarehouse } from './warehouseAccess.js';

const warehouseOrdersRouter = Router();
const warehouseOrdersController = new WarehouseOrdersController();
const warehousePalletsController = new WarehousePalletsController();

warehouseOrdersRouter.get('/', canReadWarehouse, warehouseOrdersController.getOrders);
warehouseOrdersRouter.get('/statuses', canReadWarehouse, warehouseOrdersController.getOrderStatuses);
warehouseOrdersRouter.get('/item-statuses', canReadWarehouse, warehouseOrdersController.getItemStatuses);
warehouseOrdersRouter.post('/:id/pallets/transport-weights', canWriteWarehouse, warehousePalletsController.finalizePalletsTransport);
warehouseOrdersRouter.post(
    '/:id/no-pallets/transport-pallets',
    canWriteWarehouse,
    warehousePalletsController.finalizeNoPalletsTransport,
);
warehouseOrdersRouter.get('/:id', canReadWarehouse, warehouseOrdersController.getOrder);
warehouseOrdersRouter.post('/', canWriteWarehouse, warehouseOrdersController.createOrder);
warehouseOrdersRouter.patch('/:id/status', canWriteWarehouse, warehouseOrdersController.patchOrderStatus);
warehouseOrdersRouter.post('/:id/archive', canWriteWarehouse, warehouseOrdersController.archiveOrder);
warehouseOrdersRouter.post('/:id/restore', canWriteWarehouse, warehouseOrdersController.restoreOrder);

export default warehouseOrdersRouter;
