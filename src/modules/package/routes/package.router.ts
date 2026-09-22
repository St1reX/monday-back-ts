import { Router } from 'express';
import { PackageController } from '../controllers/package.controller.js';
import { canReadPackages, canWritePackages } from './packageAccess.js';

const packageRouter = Router({ mergeParams: true });
const packageController = new PackageController();

packageRouter.get('/', canReadPackages, packageController.getPackages);
packageRouter.get('/print-clients', canReadPackages, packageController.getWarehousePrintClients);
packageRouter.post('/', canWritePackages, packageController.addPackage);
packageRouter.get('/:packageId', canReadPackages, packageController.getPackage);
packageRouter.patch('/:packageId', canWritePackages, packageController.patchPackage);
packageRouter.delete('/:packageId', canWritePackages, packageController.deletePackage);
packageRouter.post('/:packageId/items', canWritePackages, packageController.addItem);
packageRouter.delete('/:packageId/items/:itemId', canWritePackages, packageController.removeItem);
packageRouter.post('/:packageId/finish', canWritePackages, packageController.finishPackage);
packageRouter.post('/:packageId/label', canWritePackages, packageController.generateLabel);
packageRouter.post('/:packageId/print-label', canWritePackages, packageController.printLabel);
packageRouter.post(
    '/:packageId/finish-with-label-print',
    canWritePackages,
    packageController.finishWithLabelPrint,
);

export default packageRouter;
