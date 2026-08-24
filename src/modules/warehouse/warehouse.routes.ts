import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireModuleOrEnvApiKey } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { WarehousePalletsController } from '../pallets/controllers/warehousePallets.controller.js';
import { WarehouseOrdersController } from './controllers/warehouseOrders.controller.js';
import { WarehousePackagesController } from './controllers/warehousePackages.controller.js';

const warehouseApiKeys = [env.MAGAZYN_API_KEY].filter((key): key is string => Boolean(key));
const canReadWarehouse = requireModuleOrEnvApiKey([
    { module: modules.warehouse, level: accessLevels.read },
], warehouseApiKeys);
const canWriteWarehouse = requireModuleOrEnvApiKey([
    { module: modules.warehouse, level: accessLevels.write },
], warehouseApiKeys);

const warehouseRouter = Router();
const warehouseOrdersController = new WarehouseOrdersController();
const warehousePackagesController = new WarehousePackagesController();
const warehousePalletsController = new WarehousePalletsController();

warehouseRouter.get('/orders', canReadWarehouse, warehouseOrdersController.getOrders);
warehouseRouter.get('/orders/statuses', canReadWarehouse, warehouseOrdersController.getOrderStatuses);
warehouseRouter.get('/orders/item-statuses', canReadWarehouse, warehouseOrdersController.getItemStatuses);
warehouseRouter.get('/orders/:id/packages', canReadWarehouse, warehousePackagesController.getPackages);
warehouseRouter.post('/orders/:id/packages', canWriteWarehouse, warehousePackagesController.addPackage);
warehouseRouter.get('/orders/:id/packages/:packageId', canReadWarehouse, warehousePackagesController.getPackage);
warehouseRouter.patch('/orders/:id/packages/:packageId', canWriteWarehouse, warehousePackagesController.patchPackage);
warehouseRouter.delete('/orders/:id/packages/:packageId', canWriteWarehouse, warehousePackagesController.deletePackage);
warehouseRouter.post('/orders/:id/packages/:packageId/items', canWriteWarehouse, warehousePackagesController.addItem);
warehouseRouter.delete('/orders/:id/packages/:packageId/items/:itemId', canWriteWarehouse, warehousePackagesController.removeItem);
warehouseRouter.post('/orders/:id/packages/:packageId/finish', canWriteWarehouse, warehousePackagesController.finishPackage);
warehouseRouter.post('/orders/:id/packages/:packageId/label', canWriteWarehouse, warehousePackagesController.generateLabel);
warehouseRouter.post('/orders/:id/packages/:packageId/print-label', canWriteWarehouse, warehousePackagesController.printLabel);
warehouseRouter.post('/orders/:id/packages/:packageId/finish-with-label-print', canWriteWarehouse, warehousePackagesController.finishWithLabelPrint);
warehouseRouter.get('/orders/:id/pallets', canReadWarehouse, warehousePalletsController.getPallets);
warehouseRouter.post('/orders/:id/pallets', canWriteWarehouse, warehousePalletsController.addPallet);
warehouseRouter.get('/orders/:id/pallets/:palletId', canReadWarehouse, warehousePalletsController.getPallet);
warehouseRouter.patch('/orders/:id/pallets/:palletId/status', canWriteWarehouse, warehousePalletsController.patchPalletStatus);
warehouseRouter.patch('/orders/:id/pallets/:palletId', canWriteWarehouse, warehousePalletsController.patchPallet);
warehouseRouter.delete('/orders/:id/pallets/:palletId', canWriteWarehouse, warehousePalletsController.deletePallet);
warehouseRouter.post('/orders/:id/pallets/:palletId/items', canWriteWarehouse, warehousePalletsController.addItem);
warehouseRouter.delete('/orders/:id/pallets/:palletId/items/:itemId', canWriteWarehouse, warehousePalletsController.removeItem);
warehouseRouter.get('/orders/:id', canReadWarehouse, warehouseOrdersController.getOrder);
warehouseRouter.post('/orders', canWriteWarehouse, warehouseOrdersController.createOrder);
warehouseRouter.patch('/orders/:id/status', canWriteWarehouse, warehouseOrdersController.patchOrderStatus);
warehouseRouter.post('/orders/:id/archive', canWriteWarehouse, warehouseOrdersController.archiveOrder);
warehouseRouter.post('/orders/:id/restore', canWriteWarehouse, warehouseOrdersController.restoreOrder);

export default warehouseRouter;
