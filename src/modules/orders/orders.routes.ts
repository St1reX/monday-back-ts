import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { OrderPalletsController } from '../pallets/controllers/orderPallets.controller.js';
import { CuttingPalletsController } from './controllers/cuttingPallets.controller.js';
import { OrderItemsController } from './controllers/orderItems.controller.js';
import { OrdersController } from './controllers/orders.controller.js';

const canReadOrders = requireModule([
    { module: modules.orders, level: accessLevels.read },
]);
const canWriteOrders = requireModule([
    { module: modules.orders, level: accessLevels.write },
]);
const canManageOrders = requireModule([
    { module: modules.orders, level: accessLevels.manage },
]);
const ordersRouter = Router();
const ordersController = new OrdersController();
const orderItemsController = new OrderItemsController();
const orderPalletsController = new OrderPalletsController();
const cuttingPalletsController = new CuttingPalletsController();

ordersRouter.get('/statuses', canReadOrders, ordersController.getStatuses);
ordersRouter.get('/item-statuses', canReadOrders, orderItemsController.getStatuses);
ordersRouter.get('/items/batch', canReadOrders, orderItemsController.getItemsBatch);
ordersRouter.get('/laser-statuses', canReadOrders, orderItemsController.getLaserStatuses);
ordersRouter.post('/:id/ready-for-warehouse', canWriteOrders, ordersController.markReadyForWarehouse);
ordersRouter.get('/:id/files/download', canReadOrders, ordersController.downloadOrderProductFilesArchive);
ordersRouter.get('/:orderId/items', canReadOrders, orderItemsController.getItems);
ordersRouter.post('/:orderId/items/assign-machine', canWriteOrders, orderItemsController.assignMachineToUnassignedItems);
ordersRouter.patch('/:orderId/items/:itemId/status', canWriteOrders, orderItemsController.patchItemStatus);
ordersRouter.patch('/:orderId/items/:itemId/laser-status', canWriteOrders, orderItemsController.patchItemLaserStatus);
ordersRouter.put('/:orderId/items/:itemId/pallet', canWriteOrders, orderPalletsController.assignItemPallet);
ordersRouter.put('/:orderId/items/:itemId/cutting-pallet', canWriteOrders, cuttingPalletsController.assignItem);
ordersRouter.patch('/:orderId/items/:itemId', canWriteOrders, orderItemsController.patchItem);
ordersRouter.get('/:orderId/pallets', canReadOrders, orderPalletsController.getPallets);
ordersRouter.get('/:orderId/cutting-pallets', canReadOrders, cuttingPalletsController.getPallets);
ordersRouter.post('/:orderId/cutting-pallets', canWriteOrders, cuttingPalletsController.createPallet);
ordersRouter.delete('/:orderId/cutting-pallets/:cuttingPalletId', canManageOrders, cuttingPalletsController.deletePallet);
ordersRouter.get('/:orderId/pallets/importable', canReadOrders, orderPalletsController.getImportablePallets);
ordersRouter.get('/:orderId/pallets/owners', canWriteOrders, orderPalletsController.getPalletOwners);
ordersRouter.post('/:orderId/pallets/import', canWriteOrders, orderPalletsController.importPallet);
ordersRouter.post('/:orderId/pallets', canWriteOrders, orderPalletsController.addPallet);
ordersRouter.post('/:orderId/pallets/:palletId/ready', canWriteOrders, orderPalletsController.markPalletReady);
ordersRouter.put('/:orderId/pallets/:palletId/items', canWriteOrders, orderPalletsController.setPalletItems);
ordersRouter.patch('/:orderId/pallets/:palletId', canWriteOrders, orderPalletsController.patchPallet);
ordersRouter.delete('/:orderId/pallets/:palletId', canManageOrders, orderPalletsController.deletePallet);
ordersRouter.get('/', canReadOrders, ordersController.getOrders);
ordersRouter.get('/:id', canReadOrders, ordersController.getOrder);
ordersRouter.patch('/:id/menu', canWriteOrders, ordersController.patchOrderFromMenu);
ordersRouter.delete('/:id/permanent', canManageOrders, ordersController.deleteOrderPermanently);

export default ordersRouter;
