import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { OrderChatController } from './controllers/orderChat.controller.js';

const canReadChat = requireModule([
    { module: modules.orderChat, level: accessLevels.read },
]);
const canWriteChat = requireModule([
    { module: modules.orderChat, level: accessLevels.write },
]);
const canManageChat = requireModule([
    { module: modules.orderChat, level: accessLevels.manage },
]);

const chatRouter = Router();
const orderChatController = new OrderChatController();

chatRouter.get('/orders/unread-counts', canReadChat, orderChatController.getUnreadCounts);
chatRouter.get('/orders/message-counts', canReadChat, orderChatController.getMessageCounts);
chatRouter.get('/orders/:orderId/messages', canReadChat, orderChatController.getMessages);
chatRouter.post('/orders/:orderId/messages', canWriteChat, orderChatController.createMessage);
chatRouter.post('/orders/:orderId/typing', canWriteChat, orderChatController.notifyTyping);
chatRouter.post('/orders/:orderId/read', canReadChat, orderChatController.markAsRead);
chatRouter.delete('/orders/:orderId/messages/:messageId', canManageChat, orderChatController.deleteMessage);

export default chatRouter;
