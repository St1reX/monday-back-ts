import { Router } from 'express';
import { WarehousePalletsController } from '../../pallets/controllers/warehousePallets.controller.js';
import { WarehouseOrdersController } from '../controllers/warehouseOrders.controller.js';
import { warehouseOrderImportUpload } from '../uploads/warehouseOrderImport.upload.js';
import { warehouseOrderFilesUpload } from '../uploads/warehouseOrderFiles.upload.js';
import { canReadWarehouse, canWriteWarehouse } from './warehouseAccess.js';

const warehouseOrdersRouter = Router();
const warehouseOrdersController = new WarehouseOrdersController();
const warehousePalletsController = new WarehousePalletsController();

warehouseOrdersRouter.get('/', canReadWarehouse, warehouseOrdersController.getOrders);
warehouseOrdersRouter.get('/statuses', canReadWarehouse, warehouseOrdersController.getOrderStatuses);
warehouseOrdersRouter.get('/item-statuses', canReadWarehouse, warehouseOrdersController.getItemStatuses);
warehouseOrdersRouter.post(
    '/import/validate',
    canWriteWarehouse,
    warehouseOrderImportUpload.single('file'),
    warehouseOrdersController.validateImport,
);
warehouseOrdersRouter.post(
    '/import',
    canWriteWarehouse,
    warehouseOrderImportUpload.single('file'),
    warehouseOrdersController.createOrderFromImport,
);
warehouseOrdersRouter.post(
    '/:id/files',
    canWriteWarehouse,
    warehouseOrderFilesUpload.array('files', 20),
    warehouseOrdersController.uploadOrderFiles,
);
warehouseOrdersRouter.get(
    '/:id/files/download',
    canReadWarehouse,
    warehouseOrdersController.downloadOrderFiles,
);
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
