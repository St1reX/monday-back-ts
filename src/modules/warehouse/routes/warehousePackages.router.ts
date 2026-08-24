import { Router } from 'express';
import { WarehousePackagesController } from '../controllers/warehousePackages.controller.js';
import { canReadWarehouse, canWriteWarehouse } from './warehouseAccess.js';

const warehousePackagesRouter = Router({ mergeParams: true });
const warehousePackagesController = new WarehousePackagesController();

warehousePackagesRouter.get('/', canReadWarehouse, warehousePackagesController.getPackages);
warehousePackagesRouter.post('/', canWriteWarehouse, warehousePackagesController.addPackage);
warehousePackagesRouter.get('/:packageId', canReadWarehouse, warehousePackagesController.getPackage);
warehousePackagesRouter.patch('/:packageId', canWriteWarehouse, warehousePackagesController.patchPackage);
warehousePackagesRouter.delete('/:packageId', canWriteWarehouse, warehousePackagesController.deletePackage);
warehousePackagesRouter.post('/:packageId/items', canWriteWarehouse, warehousePackagesController.addItem);
warehousePackagesRouter.delete('/:packageId/items/:itemId', canWriteWarehouse, warehousePackagesController.removeItem);
warehousePackagesRouter.post('/:packageId/finish', canWriteWarehouse, warehousePackagesController.finishPackage);
warehousePackagesRouter.post('/:packageId/label', canWriteWarehouse, warehousePackagesController.generateLabel);
warehousePackagesRouter.post('/:packageId/print-label', canWriteWarehouse, warehousePackagesController.printLabel);
warehousePackagesRouter.post(
    '/:packageId/finish-with-label-print',
    canWriteWarehouse,
    warehousePackagesController.finishWithLabelPrint,
);

export default warehousePackagesRouter;
