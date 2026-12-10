import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ProductAssignmentsController } from './controllers/productAssignments.controller.js';
import { ContainersController } from './controllers/containers.controller.js';
import { ProductFilesController } from './controllers/productFiles.controller.js';
import { ProductsController } from './controllers/products.controller.js';
import {
    productCreateUpload,
    productDxfUpload,
    productProductionElementDxfUpload,
    productManufacturingUpload,
    productPhotoUpload,
} from './uploads/products.upload.js';

const canReadProducts = requireModule([
    { module: modules.products, level: accessLevels.read },
]);
const canWriteProducts = requireModule([
    { module: modules.products, level: accessLevels.write },
]);
const canManageProducts = requireModule([
    { module: modules.products, level: accessLevels.manage },
]);

const productsRouter = Router();
const productsController = new ProductsController();
const productAssignmentsController = new ProductAssignmentsController();
const containersController = new ContainersController();
const productFilesController = new ProductFilesController();

productsRouter.get('/', canReadProducts, productsController.getProducts);
productsRouter.get('/assignees', canReadProducts, productAssignmentsController.getAssignees);
productsRouter.get('/containers', canReadProducts, containersController.getContainers);
productsRouter.post('/containers', canWriteProducts, containersController.createContainer);
productsRouter.patch('/containers/:containerId', canWriteProducts, containersController.patchContainer);
productsRouter.delete('/containers/:containerId', canManageProducts, containersController.deleteContainer);
productsRouter.get('/:id', canReadProducts, productsController.getProduct);
productsRouter.post(
    '/',
    canWriteProducts,
    productCreateUpload.fields([
        { name: 'image', maxCount: 1 },
        { name: 'dxf', maxCount: 10 },
        { name: 'manufacturingFiles', maxCount: 10 },
    ]),
    productsController.addProduct,
);
productsRouter.patch('/:id', canWriteProducts, productsController.patchProduct);
productsRouter.patch('/:id/stock-settings', canWriteProducts, productsController.patchProductStockSettings);
productsRouter.delete('/:id', canManageProducts, productsController.deleteProduct);

productsRouter.put('/:id/assignment', canWriteProducts, productAssignmentsController.setSkuAssignment);

productsRouter.post(
    '/:id/images',
    canWriteProducts,
    productPhotoUpload.single('image'),
    productFilesController.setProductImage,
);
productsRouter.delete('/:id/images', canWriteProducts, productFilesController.deleteProductImage);

productsRouter.get('/:id/files/download', canReadProducts, productFilesController.downloadFilesArchive);
productsRouter.get('/:id/dxf', canReadProducts, productFilesController.getDxfFiles);
productsRouter.post(
    '/:id/dxf',
    canWriteProducts,
    productDxfUpload.single('dxf'),
    productFilesController.addDxfFile,
);
productsRouter.delete('/:id/dxf/:fileId', canWriteProducts, productFilesController.deleteDxfFile);

productsRouter.post(
    '/:id/production-elements/:elementId/dxf',
    canWriteProducts,
    productProductionElementDxfUpload.single('dxf'),
    productFilesController.setProductionElementDxfFile,
);
productsRouter.get('/:id/manufacturing-files', canReadProducts, productFilesController.getManufacturingFiles);
productsRouter.post(
    '/:id/manufacturing-files',
    canWriteProducts,
    productManufacturingUpload.single('file'),
    productFilesController.addManufacturingFile,
);
productsRouter.delete(
    '/:id/manufacturing-files/:fileId',
    canWriteProducts,
    productFilesController.deleteManufacturingFile,
);

export default productsRouter;
