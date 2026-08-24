import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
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

ordersRouter.get('/statuses', canReadOrders, ordersController.getStatuses);
ordersRouter.get('/contractors', canReadOrders, ordersController.getContractors);
ordersRouter.get('/', canReadOrders, ordersController.getOrders);
ordersRouter.get('/:id', canReadOrders, ordersController.getOrder);
ordersRouter.post('/', canWriteOrders, ordersController.createOrder);
ordersRouter.patch('/:id', canWriteOrders, ordersController.patchOrder);
ordersRouter.delete('/:id', canManageOrders, ordersController.deleteOrder);

export default ordersRouter;
