import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ProductAssignmentsController } from './controllers/productAssignments.controller.js';
import { ProductsController } from './controllers/products.controller.js';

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

productsRouter.get('/', canReadProducts, productsController.getProducts);
productsRouter.get('/:id', canReadProducts, productsController.getProduct);
productsRouter.post('/', canWriteProducts, productsController.addProduct);
productsRouter.patch('/:id', canWriteProducts, productsController.patchProduct);
productsRouter.delete('/:id', canManageProducts, productsController.deleteProduct);

productsRouter.get('/:id/assignment', canReadProducts, productAssignmentsController.getSkuAssignment);
productsRouter.put('/:id/assignment', canWriteProducts, productAssignmentsController.setSkuAssignment);

export default productsRouter;
