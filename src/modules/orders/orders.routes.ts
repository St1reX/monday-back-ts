import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { OrderItemsController } from './controllers/orderItems.controller.js';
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
const orderItemsController = new OrderItemsController();

ordersRouter.get('/statuses', canReadOrders, ordersController.getStatuses);
ordersRouter.get('/item-statuses', canReadOrders, orderItemsController.getStatuses);
ordersRouter.get('/laser-statuses', canReadOrders, orderItemsController.getLaserStatuses);
ordersRouter.get('/contractors', canReadOrders, ordersController.getContractors);
ordersRouter.get('/:orderId/items', canReadOrders, orderItemsController.getItems);
ordersRouter.post('/:orderId/items', canWriteOrders, orderItemsController.addItem);
ordersRouter.patch('/:orderId/items/:itemId', canWriteOrders, orderItemsController.patchItem);
ordersRouter.delete('/:orderId/items/:itemId', canManageOrders, orderItemsController.deleteItem);
ordersRouter.get('/', canReadOrders, ordersController.getOrders);
ordersRouter.get('/:id', canReadOrders, ordersController.getOrder);
ordersRouter.post('/', canWriteOrders, ordersController.createOrder);
ordersRouter.patch('/:id', canWriteOrders, ordersController.patchOrder);
ordersRouter.delete('/:id', canManageOrders, ordersController.deleteOrder);

export default ordersRouter;
