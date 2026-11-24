import { Router } from 'express';
import { WarehousePalletsController } from '../../pallets/controllers/warehousePallets.controller.js';
import { canReadWarehouse, canWriteWarehouse } from './warehouseAccess.js';

const warehousePalletsRouter = Router({ mergeParams: true });
const warehousePalletsController = new WarehousePalletsController();

warehousePalletsRouter.get('/', canReadWarehouse, warehousePalletsController.getPallets);
warehousePalletsRouter.post('/', canWriteWarehouse, warehousePalletsController.addPallet);
warehousePalletsRouter.get('/statuses', canReadWarehouse, warehousePalletsController.getStatuses);
warehousePalletsRouter.get('/:palletId', canReadWarehouse, warehousePalletsController.getPallet);
warehousePalletsRouter.patch('/:palletId/status', canWriteWarehouse, warehousePalletsController.patchPalletStatus);
warehousePalletsRouter.patch('/:palletId', canWriteWarehouse, warehousePalletsController.patchPallet);
warehousePalletsRouter.delete('/:palletId', canWriteWarehouse, warehousePalletsController.deletePallet);
warehousePalletsRouter.post('/:palletId/items', canWriteWarehouse, warehousePalletsController.addItem);
warehousePalletsRouter.delete('/:palletId/items/:itemId', canWriteWarehouse, warehousePalletsController.removeItem);
warehousePalletsRouter.post('/:palletId/assignments', canWriteWarehouse, warehousePalletsController.assignPalletToDepartmentOrder);
warehousePalletsRouter.delete('/:palletId/assignments/:departmentOrderId', canWriteWarehouse, warehousePalletsController.removePalletDepartmentOrderAssignment);

export default warehousePalletsRouter;
