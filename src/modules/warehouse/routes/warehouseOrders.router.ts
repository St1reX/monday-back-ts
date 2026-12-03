import { Router } from 'express';
import { WarehouseOrdersController } from '../controllers/warehouseOrders.controller.js';
import { warehouseOrderImportUpload } from '../uploads/warehouseOrderImport.upload.js';
import { warehouseOrderFilesUpload } from '../uploads/warehouseOrderFiles.upload.js';
import { canManageWarehouse, canReadWarehouse, canWriteWarehouse } from './warehouseAccess.js';

const warehouseOrdersRouter = Router();
const warehouseOrdersController = new WarehouseOrdersController();

warehouseOrdersRouter.get('/', canReadWarehouse, warehouseOrdersController.getOrders);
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
warehouseOrdersRouter.get('/:id', canReadWarehouse, warehouseOrdersController.getOrder);
warehouseOrdersRouter.post('/', canWriteWarehouse, warehouseOrdersController.createOrder);
warehouseOrdersRouter.post('/:id/merge', canManageWarehouse, warehouseOrdersController.mergeOrders);
warehouseOrdersRouter.post('/:id/send-to-collection', canWriteWarehouse, warehouseOrdersController.sendToCollection);
warehouseOrdersRouter.post('/:id/start-collection', canWriteWarehouse, warehouseOrdersController.startCollection);
warehouseOrdersRouter.post('/:id/items', canWriteWarehouse, warehouseOrdersController.addItem);
warehouseOrdersRouter.post('/:id/finish-collection', canWriteWarehouse, warehouseOrdersController.finishCollection);
warehouseOrdersRouter.post('/:id/finish-collection/force', canManageWarehouse, warehouseOrdersController.finishCollection);
warehouseOrdersRouter.post('/:id/mark-ready-for-transport', canWriteWarehouse, warehouseOrdersController.markReadyForTransport);
warehouseOrdersRouter.post('/:id/ship', canWriteWarehouse, warehouseOrdersController.ship);
warehouseOrdersRouter.delete('/:id', canManageWarehouse, warehouseOrdersController.deleteOrder);

export default warehouseOrdersRouter;
