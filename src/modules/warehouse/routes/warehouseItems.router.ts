import { Router } from 'express';
import { WarehouseItemsController } from '../controllers/warehouseItems.controller.js';
import { canWriteWarehouse } from './warehouseAccess.js';

const warehouseItemsRouter = Router({ mergeParams: true });
const warehouseItemsController = new WarehouseItemsController();

warehouseItemsRouter.patch('/:itemId/status', canWriteWarehouse, warehouseItemsController.patchItemStatus);
warehouseItemsRouter.delete('/:itemId/error', canWriteWarehouse, warehouseItemsController.deleteErrorItem);
warehouseItemsRouter.post('/:itemId/send-to-department', canWriteWarehouse, warehouseItemsController.sendErrorItemToDepartment);
warehouseItemsRouter.post(
    '/:itemId/add-to-warehouse-pallet',
    canWriteWarehouse,
    warehouseItemsController.addErrorItemToPallet,
);

export default warehouseItemsRouter;
